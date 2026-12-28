import { randomUUID } from 'node:crypto';
import { expect, test } from 'vitest';
import { FocusSession } from '../src/models/focus-session.js';
import { User } from '../src/models/user.js';
import { focusOverview, summarizeFocus } from '../src/services/focus.js';
import { addTask, newUser, useDatabase, type Agent } from './helpers.js';

useDatabase();

const session = (fields: Record<string, unknown> = {}) => ({
  id: randomUUID(),
  startedAt: new Date(Date.now() - 1_500_000).toISOString(),
  seconds: 1500,
  completed: true,
  ...fields,
});
const save = (agent: Agent, fields?: Record<string, unknown>) => agent.post('/api/focus/sessions').send(session(fields));

test('a session counts for its task, and is saved once however often it is sent', async () => {
  const { agent } = await newUser();
  const task = await addTask(agent, { title: 'Write the report' });
  const body = session({ taskId: task.id });
  await Promise.all([1, 2, 3].map(() => agent.post('/api/focus/sessions').send(body).expect(201)));
  await save(agent, { taskId: task.id, seconds: 300, completed: false }).expect(201);

  expect((await agent.get(`/api/focus/tasks/${task.id}`).expect(200)).body).toEqual({ seconds: 1800, sessions: 2 });
  const { body: overview } = await agent.get('/api/focus').expect(200);
  expect(overview.week).toHaveLength(7);
  expect(overview.recent).toHaveLength(2);
  expect(overview.recent[0]).toMatchObject({ taskId: task.id, title: 'Write the report' });
});

test('days follow the time zone of the account', async () => {
  const { agent, id } = await newUser(undefined, { timeZone: 'Asia/Kathmandu' });
  // 18:30 UTC is already 00:15 the next day in Kathmandu.
  await save(agent, { startedAt: '2026-01-10T18:30:00Z' }).expect(201);
  await save(agent, { startedAt: '2026-01-10T18:00:00Z' }).expect(201);
  const { today, week, streak } = await focusOverview((await User.findById(id))!, '2026-01-11');
  expect(today).toEqual({ day: '2026-01-11', seconds: 1500, completed: 1 });
  expect(week.at(-2)).toEqual({ day: '2026-01-10', seconds: 1500, completed: 1 });
  expect(streak).toBe(2);
});

test('someone else’s task is not linked or shown', async () => {
  const [owner, other] = await Promise.all([newUser(), newUser()]);
  const task = await addTask(owner.agent, { title: 'Private' });
  const { body } = await save(other.agent, { taskId: task.id }).expect(201);
  expect(body.session).toMatchObject({ taskId: null, title: '' });
  await other.agent.get(`/api/focus/tasks/${task.id}`).expect(404);
  expect((await owner.agent.get('/api/focus')).body.recent).toEqual([]);
});

test('the time stays when its task is deleted, and goes with the account', async () => {
  const { agent, id, password } = await newUser();
  const task = await addTask(agent, { title: 'Short lived' });
  await save(agent, { taskId: task.id }).expect(201);
  await agent.delete(`/api/tasks/${task.id}`).expect(204);
  expect((await agent.get('/api/focus')).body.recent).toMatchObject([{ taskId: null, title: 'Short lived', seconds: 1500 }]);
  await agent.delete('/api/me').send({ password }).expect(204);
  expect(await FocusSession.countDocuments({ userId: id })).toBe(0);
});

test('bad sessions are refused', async () => {
  const { agent } = await newUser();
  await save(agent, { id: 'one' }).expect(400);
  await save(agent, { seconds: 0 }).expect(400);
  await save(agent, { seconds: 999_999 }).expect(400);
  await save(agent, { startedAt: new Date(Date.now() + 86_400_000).toISOString() }).expect(400);
});

test('timer settings have defaults and change one at a time', async () => {
  const { agent } = await newUser();
  expect((await agent.get('/api/me')).body.user.timer).toEqual({ focus: 25, short: 5, long: 15, sound: true, autoStart: false });
  const { body } = await agent.patch('/api/me').send({ timer: { focus: 50 } }).expect(200);
  expect(body.user.timer).toEqual({ focus: 50, short: 5, long: 15, sound: true, autoStart: false });
  await agent.patch('/api/me').send({ timer: { focus: 0 } }).expect(400);
});

test('the streak waits for today, and ends at a day without a finished session', () => {
  const day = (date: string, completed = 1) => ({ day: date, seconds: 1500, completed });
  const streak = (...days: ReturnType<typeof day>[]) => summarizeFocus(days, '2026-03-02').streak;
  expect(streak()).toBe(0);
  expect(streak(day('2026-03-01'), day('2026-02-28'))).toBe(2);
  expect(streak(day('2026-03-02'), day('2026-03-01'), day('2026-02-28'))).toBe(3);
  expect(streak(day('2026-03-02'), day('2026-03-01', 0), day('2026-02-28'))).toBe(1);
  expect(streak(day('2026-02-28'))).toBe(0);
});
