import request from 'supertest';
import { expect, test, vi } from 'vitest';
import { createApp } from '../src/app.js';
import mongoose from 'mongoose';
import { Reminder } from '../src/models/reminder.js';
import { Task } from '../src/models/task.js';
import { User } from '../src/models/user.js';
import * as mail from '../src/services/mail.js';
import { addTask, newUser, useDatabase } from './helpers.js';

useDatabase();

test('signing up starts a session in an HTTP-only cookie and stores no plain password or token', async () => {
  const app = createApp();
  const response = await request(app)
    .post('/api/auth/signup')
    .send({ name: ' Asha ', email: ' Asha@Example.com ', password: 'a long password', timeZone: 'Asia/Kathmandu' })
    .expect(201);
  expect(response.body.user).toMatchObject({ name: 'Asha', email: 'asha@example.com', timeZone: 'Asia/Kathmandu' });
  const cookie = response.headers['set-cookie']![0]!;
  expect(cookie).toMatch(/HttpOnly/);
  expect(cookie).toMatch(/SameSite=Lax/);
  const stored = JSON.stringify(await User.findOne({ email: 'asha@example.com' }));
  expect(stored).not.toContain('a long password');
  expect(stored).not.toContain(cookie.split('=')[1]!.split(';')[0]);
});

test('signup explains bad fields and a taken email', async () => {
  const app = createApp();
  const bad = await request(app).post('/api/auth/signup').send({ name: '', email: 'nope', password: 'short', timeZone: 'Mars/Base' }).expect(400);
  expect(Object.keys(bad.body.error.fields).sort()).toEqual(['email', 'name', 'password', 'timeZone']);
  const { email } = await newUser(app);
  const taken = await request(app).post('/api/auth/signup').send({ name: 'X', email, password: 'another password' }).expect(409);
  expect(taken.body.error.fields.email).toMatch(/already exists/);
});

test('login works with the right password only, and logout ends the session on the server', async () => {
  const app = createApp();
  const { email, password } = await newUser(app);
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email, password: 'wrong password' }).expect(401);
  await agent.get('/api/me').expect(401);
  const login = await agent.post('/api/auth/login').send({ email, password }).expect(200);
  await agent.get('/api/me').expect(200);
  await agent.post('/api/auth/logout').expect(204);
  const cookie = login.headers['set-cookie']![0]!.split(';')[0]!;
  await request(app).get('/api/me').set('Cookie', cookie).expect(401);
});

test('query objects cannot be smuggled into login', async () => {
  const { email } = await newUser();
  await request(createApp()).post('/api/auth/login').send({ email, password: { $ne: '' } }).expect(400);
  await request(createApp()).post('/api/auth/login').send({ email: { $gt: '' }, password: 'x' }).expect(400);
});

test('repeated wrong passwords are stopped, even when the last one is right', async () => {
  const app = createApp();
  const { email, password } = await newUser(app);
  for (let attempt = 0; attempt < 10; attempt += 1) {
    await request(app).post('/api/auth/login').send({ email, password: 'wrong password' }).expect(401);
  }
  const blocked = await request(app).post('/api/auth/login').send({ email, password }).expect(429);
  expect(blocked.body.error.message).toMatch(/Wait 15 minutes/);
});

test('changes sent from another website are refused', async () => {
  const { agent } = await newUser();
  await agent.post('/api/tasks').set('Origin', 'https://evil.example').send({ title: 'A' }).expect(403);
  await agent.post('/api/tasks').set('Origin', 'http://localhost:3000').send({ title: 'A' }).expect(201);
});

test('a reset link works once, replaces the password and ends other sessions', async () => {
  const app = createApp();
  const { agent, email, password } = await newUser(app);
  const send = vi.spyOn(mail, 'sendMail').mockResolvedValue();
  const known = await request(app).post('/api/auth/forgot-password').send({ email }).expect(202);
  const unknown = await request(app).post('/api/auth/forgot-password').send({ email: 'nobody@example.com' }).expect(202);
  expect(known.body).toEqual(unknown.body);
  await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  const token = new URL(send.mock.calls[0]![0].action.url).searchParams.get('token');
  send.mockRestore();

  await request(app).post('/api/auth/reset-password').send({ token, password: 'a brand new password' }).expect(200);
  await request(app).post('/api/auth/reset-password').send({ token, password: 'and another password' }).expect(400);
  await agent.get('/api/me').expect(401);
  await request(app).post('/api/auth/login').send({ email, password }).expect(401);
  await request(app).post('/api/auth/login').send({ email, password: 'a brand new password' }).expect(200);
});

test('deleting an account needs the password and removes all of its data, and nobody else’s', async () => {
  const app = createApp();
  const { agent, id, password } = await newUser(app);
  const other = await newUser(app);
  await addTask(agent, { due: '2099-01-01' });
  await addTask(other.agent, { due: '2099-01-01' });
  // Left over from the job tracker the app grew from.
  const old = mongoose.connection.collection('applications');
  await old.insertMany([{ userId: new mongoose.Types.ObjectId(id) }, { userId: new mongoose.Types.ObjectId(other.id) }]);

  await agent.delete('/api/me').send({ password: 'wrong password' }).expect(400);
  await agent.delete('/api/me').send({ password }).expect(204);
  await agent.get('/api/me').expect(401);
  expect(await User.countDocuments({ _id: id })).toBe(0);
  expect(await Task.countDocuments({ userId: id })).toBe(0);
  expect(await Reminder.countDocuments({ userId: id })).toBe(0);
  expect(await old.countDocuments({ userId: new mongoose.Types.ObjectId(id) })).toBe(0);
  expect(await Task.countDocuments({ userId: other.id })).toBe(1);
  expect(await Reminder.countDocuments({ userId: other.id })).toBe(1);
  expect(await old.countDocuments()).toBe(1);
});

test('preferences are saved one at a time', async () => {
  const { agent } = await newUser();
  await agent.patch('/api/me').send({ prefs: { waitingDays: 10 } }).expect(200);
  const { body } = await agent.patch('/api/me').send({ name: 'New Name' }).expect(200);
  expect(body.user).toMatchObject({ name: 'New Name', prefs: { waitingDays: 10, emailReminders: true } });
  await agent.patch('/api/me').send({ prefs: { waitingDays: 0 } }).expect(400);
});
