import request from 'supertest';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { User } from '../src/models/user.js';
import * as mail from '../src/services/mail.js';
import { useDatabase } from './helpers.js';

useDatabase();

const send = vi.spyOn(mail, 'sendMail');
beforeEach(() => void send.mockReset().mockResolvedValue());
afterEach(() => void vi.useRealTimers());

let people = 0;
async function signUp() {
  people += 1;
  const app = createApp();
  const agent = request.agent(app);
  const email = `new${people}@example.com`;
  const { body } = await agent.post('/api/auth/signup').send({ name: 'New Person', email, password: 'a long password' }).expect(201);
  await vi.waitFor(() => expect(send).toHaveBeenCalled());
  return { app, agent, email, id: body.user.id as string, user: body.user };
}
const lastCode = () => send.mock.calls.at(-1)![0].code!;
const wrongCode = () => (lastCode() === '111111' ? '222222' : '111111');
const verify = (agent: ReturnType<typeof request.agent>, code: string) => agent.post('/api/auth/verify-email').send({ code });

test('a new account opens only after the emailed code is entered', async () => {
  const { agent, email, id, user } = await signUp();
  expect(user.emailVerified).toBe(false);
  expect(send.mock.calls[0]![0]).toMatchObject({ to: email, code: expect.stringMatching(/^\d{6}$/) });
  for (const path of ['tasks', 'tasks/export.csv', 'reminders', 'notifications', 'analytics']) {
    const { body } = await agent.get(`/api/${path}`).expect(403);
    expect(body.error.code).toBe('email_not_verified');
  }
  await agent.post('/api/tasks/import').send({}).expect(403);
  expect(JSON.stringify(await User.findById(id))).not.toContain(lastCode());

  expect((await verify(agent, 'abc').expect(400)).body.error.fields.code).toMatch(/6 digits/);
  expect((await verify(agent, wrongCode()).expect(400)).body.error.code).toBe('wrong_code');
  const code = lastCode();
  const done = await verify(agent, `${code.slice(0, 3)} ${code.slice(3)}`).expect(200);
  expect(done.body.user.emailVerified).toBe(true);
  await agent.get('/api/tasks').expect(200);
});

test('a code stops working after five wrong tries, and after 15 minutes', async () => {
  const first = await signUp();
  for (let index = 0; index < 5; index += 1) await verify(first.agent, wrongCode()).expect(400);
  expect((await verify(first.agent, lastCode()).expect(400)).body.error.code).toBe('code_expired');

  send.mockClear();
  const second = await signUp();
  await User.updateOne({ _id: second.id }, { 'emailCode.expiresAt': new Date(Date.now() - 1) });
  expect((await verify(second.agent, lastCode()).expect(400)).body.error.code).toBe('code_expired');
});

test('a new code replaces the old one, at most once a minute', async () => {
  const { agent, id } = await signUp();
  const old = lastCode();
  await agent.post('/api/auth/verify-email/resend').expect(429);
  await User.updateOne({ _id: id }, { 'emailCode.sentAt': new Date(Date.now() - 61_000) });
  await agent.post('/api/auth/verify-email/resend').expect(202);
  expect(send).toHaveBeenCalledTimes(2);
  if (old !== lastCode()) await verify(agent, old).expect(400);
  await verify(agent, lastCode()).expect(200);
});

test('when the email cannot be sent, another can be asked for right away', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  send.mockRejectedValueOnce(new Error('mail server down'));
  const { agent, id } = await signUp();
  await vi.waitFor(async () => expect((await User.findById(id))!.emailCode?.hash).toBeUndefined());
  send.mockRejectedValueOnce(new Error('mail server down'));
  await agent.post('/api/auth/verify-email/resend').expect(502);
  await agent.post('/api/auth/verify-email/resend').expect(202);
  await verify(agent, lastCode()).expect(200);
});

test('a password reset link also confirms the email, and older accounts are not asked', async () => {
  const { app, agent, email, id } = await signUp();
  await request(app).post('/api/auth/forgot-password').send({ email }).expect(202);
  await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2));
  const token = new URL(send.mock.calls[1]![0].action.url).searchParams.get('token');
  const reset = await request(app).post('/api/auth/reset-password').send({ token, password: 'another long one' }).expect(200);
  expect(reset.body.user.emailVerified).toBe(true);
  await agent.get('/api/me').expect(401);

  const other = await signUp();
  await User.updateOne({ _id: other.id }, { $unset: { emailVerified: 1 } });
  await other.agent.get('/api/tasks').expect(200);
  expect(id).not.toBe(other.id);
});
