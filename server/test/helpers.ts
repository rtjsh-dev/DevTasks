import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll } from 'vitest';
import { createApp } from '../src/app.js';
import { hashPassword } from '../src/lib/crypto.js';
import { User } from '../src/models/user.js';

const SERVER = process.env.TEST_MONGODB_URI ?? 'mongodb://127.0.0.1:27017';

/** Gives each test file its own database, removed afterwards. */
export function useDatabase() {
  beforeAll(async () => {
    const dbName = `devtasks_test_${randomBytes(6).toString('hex')}`;
    await mongoose.connect(SERVER, { dbName, serverSelectionTimeoutMS: 5000 });
    await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  });
  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
}

let people = 0;

/** Creates a person whose email is confirmed, logs them in and returns an agent that keeps their session cookie. */
export async function newUser(app = createApp(), overrides: Record<string, unknown> = {}) {
  people += 1;
  const agent = request.agent(app);
  const email = `person${people}@example.com`;
  const password = 'correct horse battery';
  const person = { name: 'Test Person', email, timeZone: 'Asia/Kathmandu', ...overrides };
  const user = await User.create({ ...person, emailVerified: true, passwordHash: await hashPassword(password) });
  await agent.post('/api/auth/login').send({ email: person.email, password }).expect(200);
  return { agent, email: person.email, password, id: user.id as string };
}

export type Agent = Awaited<ReturnType<typeof newUser>>['agent'];

export async function addTask(agent: Agent, fields: Record<string, unknown> = {}) {
  const { body } = await agent
    .post('/api/tasks')
    .send({ title: `Task ${randomBytes(4).toString('hex')}`, ...fields })
    .expect(201);
  return body.task;
}
