import request from 'supertest';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { config } from '../src/config.js';
import { User } from '../src/models/user.js';
import * as mail from '../src/services/mail.js';
import { newUser, useDatabase } from './helpers.js';

useDatabase();

/** Stands in for Google's token address. */
const google = vi.fn<typeof fetch>();
const sent = vi.fn();

beforeEach(() => {
  Object.assign(config, { GOOGLE_CLIENT_ID: 'client', GOOGLE_CLIENT_SECRET: 'secret' });
  google.mockReset();
  sent.mockReset();
  vi.stubGlobal('fetch', google);
  vi.spyOn(mail, 'sendMail').mockImplementation(async (message) => sent(message));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  Object.assign(config, { GOOGLE_CLIENT_ID: undefined, GOOGLE_CLIENT_SECRET: undefined });
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const LOGIN = 'http://localhost:3000/login?google=';
const BOARD = 'http://localhost:3000/board';

/** Goes to Google and back. `claims` is what Google says about the person. */
async function signIn(claims: object, { agent = request.agent(createApp()), query = {} as Record<string, string> } = {}) {
  const start = await agent.get('/api/auth/google').query({ timeZone: 'Asia/Kathmandu' }).expect(302);
  const sentTo = new URL(start.headers.location!);
  const token = {
    iss: 'https://accounts.google.com',
    aud: 'client',
    exp: Date.now() / 1000 + 3600,
    nonce: sentTo.searchParams.get('nonce'),
    email_verified: true,
    name: 'Asha Rai',
    ...claims,
  };
  google.mockImplementation(async () => Response.json({ id_token: `x.${Buffer.from(JSON.stringify(token)).toString('base64url')}.x` }));
  const back = await agent.get('/api/auth/google/callback').query({ code: 'one-time', state: sentTo.searchParams.get('state')!, ...query }).expect(302);
  return { agent, sentTo, location: back.headers.location };
}

test('a new person gets an account, and the same one next time even if their email changed', async () => {
  const first = await signIn({ sub: 'g1', email: 'Asha@gmail.com' });
  expect(first.location).toBe(BOARD);
  expect(first.sentTo.origin).toBe('https://accounts.google.com');
  expect(first.sentTo.searchParams.get('redirect_uri')).toBe('http://localhost:3000/api/auth/google/callback');
  const { body } = await first.agent.get('/api/me').expect(200);
  expect(body).toMatchObject({ hasPassword: false, user: { name: 'Asha Rai', email: 'asha@gmail.com', timeZone: 'Asia/Kathmandu' } });

  const again = await signIn({ sub: 'g1', email: 'new@gmail.com' });
  expect((await again.agent.get('/api/me').expect(200)).body.user.id).toBe(body.user.id);
});

test('joining an account with a confirmed email changes nothing else', async () => {
  const before = await newUser(createApp(), { email: 'confirmed@gmail.com' });
  const { agent } = await signIn({ sub: 'g8', email: 'confirmed@gmail.com' });
  expect((await agent.get('/api/me').expect(200)).body).toMatchObject({ hasPassword: true, user: { id: before.id } });
  await before.agent.get('/api/me').expect(200);
});

test('joining an account with an unconfirmed email ends its password and sessions', async () => {
  const before = await newUser(createApp(), { email: 'joined@gmail.com' });
  await User.updateOne({ _id: before.id }, { emailVerified: false });
  const { agent, location } = await signIn({ sub: 'g2', email: 'joined@gmail.com' });
  expect(location).toBe(BOARD);
  expect((await agent.get('/api/me').expect(200)).body.user.id).toBe(before.id);
  await before.agent.get('/api/me').expect(401);
  await request(createApp()).post('/api/auth/login').send({ email: 'joined@gmail.com', password: before.password }).expect(401);
  await agent.get('/api/tasks').expect(200);
  expect(sent).toHaveBeenCalledWith(expect.objectContaining({ subject: 'You now log in to DevTasks with Google' }));
});

test('an existing account is left alone when Google does not run the address or it is already joined', async () => {
  const other = await newUser(createApp(), { email: 'me@another.example' });
  expect((await signIn({ sub: 'g3', email: 'me@another.example' })).location).toBe(`${LOGIN}email_taken`);
  await other.agent.get('/api/me').expect(200);
  expect((await signIn({ sub: 'g3', email: 'me@another.example', hd: 'another.example' })).location).toBe(BOARD);
  expect((await signIn({ sub: 'g4', email: 'me@another.example', hd: 'another.example' })).location).toBe(`${LOGIN}email_taken`);
  expect((await signIn({ sub: 'g5', email: 'unsure@gmail.com', email_verified: false })).location).toBe(`${LOGIN}unverified`);
});

test('answers that do not belong to this sign-in are refused', async () => {
  const person = { sub: 'g6', email: 'g6@gmail.com' };
  for (const wrong of [{ aud: 'someone else' }, { nonce: 'old' }, { iss: 'https://evil.example' }, { exp: 1 }]) {
    expect((await signIn({ ...person, ...wrong })).location).toBe(`${LOGIN}failed`);
  }
  expect((await signIn(person, { query: { state: 'guessed' } })).location).toBe(`${LOGIN}failed`);
  const stranger = await request(createApp()).get('/api/auth/google/callback').query({ code: 'x', state: 'x' }).expect(302);
  expect(stranger.headers.location).toBe(`${LOGIN}failed`);
  expect((await signIn(person, { query: { error: 'access_denied' } })).location).toBe(`${LOGIN}cancelled`);
  expect(await User.countDocuments({ email: person.email })).toBe(0);
});

test('without a password, deleting the account asks for its email', async () => {
  const { agent } = await signIn({ sub: 'g7', email: 'leaving@gmail.com' });
  await agent.delete('/api/me').send({}).expect(400);
  await agent.delete('/api/me').send({ email: 'Leaving@gmail.com' }).expect(204);
  // An account with a password still needs it.
  const other = await newUser();
  await other.agent.delete('/api/me').send({ email: other.email }).expect(400);
});

test('it stays off until both keys are set', async () => {
  config.GOOGLE_CLIENT_SECRET = undefined;
  const app = createApp();
  expect((await request(app).get('/api/auth/methods').expect(200)).body).toEqual({ google: false });
  expect((await request(app).get('/api/auth/google').expect(302)).headers.location).toBe(`${LOGIN}failed`);
});
