import { DateTime } from 'luxon';
import request from 'supertest';
import { expect, test } from 'vitest';
import { createApp } from '../src/app.js';
import { Task } from '../src/models/task.js';
import { addTask, newUser, useDatabase, type Agent } from './helpers.js';

useDatabase();

const ZONE = 'Asia/Kathmandu';
const day = (offset: number) => DateTime.now().setZone(ZONE).plus({ days: offset }).toISODate()!;
const column = async (agent: Agent, status: string) =>
  (await agent.get('/api/tasks').query({ status }).expect(200)).body.tasks.map((task: { title: string }) => task.title);

test('every task route refuses people who are logged out', async () => {
  const app = createApp();
  for (const path of ['/api/tasks', '/api/reminders', '/api/notifications', '/api/analytics', '/api/me']) {
    await request(app).get(path).expect(401);
  }
  await request(app).post('/api/tasks/import').send({ csv: 'x' }).expect(401);
});

test('one person can never read or change another person’s data', async () => {
  const app = createApp();
  const owner = await newUser(app);
  const stranger = await newUser(app);
  const task = await addTask(owner.agent, { due: '2099-01-01' });
  const withPerson = await owner.agent.post(`/api/tasks/${task.id}/people`).send({ name: 'Rosa' }).expect(201);
  const personId = withPerson.body.task.people[0].id;
  const reminderId = (await owner.agent.get('/api/reminders')).body.reminders[0].id;

  const base = `/api/tasks/${task.id}`;
  await stranger.agent.get(base).expect(404);
  await stranger.agent.patch(base).send({ title: 'Mine' }).expect(404);
  await stranger.agent.patch(`${base}/move`).send({ status: 'done' }).expect(404);
  await stranger.agent.delete(base).expect(404);
  await stranger.agent.post(`${base}/people`).send({ name: 'X' }).expect(404);
  await stranger.agent.patch(`${base}/people/${personId}`).send({ name: 'X' }).expect(404);
  await stranger.agent.delete(`${base}/people/${personId}`).expect(404);
  await stranger.agent.patch(`/api/reminders/${reminderId}`).send({ status: 'done' }).expect(404);
  await stranger.agent.delete(`/api/reminders/${reminderId}`).expect(404);
  await stranger.agent.post('/api/reminders').send({ title: 'X', dueAt: '2099-01-01T10:00:00Z', taskId: task.id }).expect(404);
  expect((await stranger.agent.get('/api/tasks').query({ archived: 'all' })).body.tasks).toEqual([]);
  expect((await stranger.agent.get('/api/reminders')).body.reminders).toEqual([]);
  expect((await stranger.agent.get('/api/tasks/export.csv')).text.trim().split('\n')).toHaveLength(1);

  // A stranger's card cannot be used as a landmark either.
  const own = await addTask(stranger.agent);
  await stranger.agent.patch(`/api/tasks/${own.id}/move`).send({ status: 'doing', beforeId: task.id }).expect(200);
  const { body } = await owner.agent.get(base).expect(200);
  expect(body.task).toMatchObject({ title: task.title, status: 'todo' });
  expect(body.task.people).toHaveLength(1);
});

test('userId in the request body is ignored', async () => {
  const app = createApp();
  const owner = await newUser(app);
  const stranger = await newUser(app);
  const task = await addTask(owner.agent, { userId: stranger.id });
  await owner.agent.patch(`/api/tasks/${task.id}`).send({ userId: stranger.id, notes: 'x' }).expect(200);
  expect(String((await Task.findById(task.id))!.userId)).toBe(owner.id);
});

test('cards keep their order within and between columns', async () => {
  const { agent } = await newUser();
  const a = await addTask(agent, { title: 'A' });
  const b = await addTask(agent, { title: 'B' });
  const c = await addTask(agent, { title: 'C' });
  expect(await column(agent, 'todo')).toEqual(['C', 'B', 'A']);

  const move = (id: string, status: string, beforeId: string | null) =>
    agent.patch(`/api/tasks/${id}/move`).send({ status, beforeId }).expect(200);
  await move(a.id, 'todo', b.id);
  expect(await column(agent, 'todo')).toEqual(['C', 'A', 'B']);
  await move(c.id, 'todo', null);
  expect(await column(agent, 'todo')).toEqual(['A', 'B', 'C']);
  await move(b.id, 'doing', null);
  await move(a.id, 'doing', b.id);
  expect(await column(agent, 'doing')).toEqual(['A', 'B']);
  expect(await column(agent, 'todo')).toEqual(['C']);
});

test('a column still sorts correctly after its number gaps run out', async () => {
  const { agent } = await newUser();
  await addTask(agent, { title: 'Last' });
  let first = await addTask(agent, { title: 'One' });
  let second = await addTask(agent, { title: 'Two' });
  const anchor = (await agent.get('/api/tasks')).body.tasks.at(-1);
  // Swapping two cards into the same slot halves the gap each time.
  for (let turn = 0; turn < 45; turn += 1) {
    await agent.patch(`/api/tasks/${second.id}/move`).send({ status: 'todo', beforeId: anchor.id }).expect(200);
    [first, second] = [second, first];
  }
  expect(await column(agent, 'todo')).toEqual([second.title, first.title, 'Last']);
  const positions = (await agent.get('/api/tasks')).body.tasks.map((task: { position: number }) => task.position);
  expect(new Set(positions).size).toBe(3);
});

test('status changes are recorded, and reordering is not', async () => {
  const { agent } = await newUser();
  const task = await addTask(agent);
  for (const status of ['todo', 'doing', 'done']) await agent.patch(`/api/tasks/${task.id}/move`).send({ status }).expect(200);
  const { body } = await agent.get(`/api/tasks/${task.id}`);
  expect(body.task.statusHistory.map(({ from, to }: { from: string; to: string }) => [from, to])).toEqual([
    [null, 'todo'],
    ['todo', 'doing'],
    ['doing', 'done'],
  ]);
});

test('adding the same open task for the same day warns first', async () => {
  const { agent } = await newUser();
  const first = await addTask(agent, { title: 'Pay the rent!', day: day(1) });
  const again = await agent.post('/api/tasks').send({ title: 'pay the RENT', day: day(1) }).expect(409);
  expect(again.body.error).toMatchObject({ code: 'duplicate', duplicates: [{ title: 'Pay the rent!' }] });
  await agent.post('/api/tasks').send({ title: 'pay the rent', day: day(1), allowDuplicate: true }).expect(201);
  await addTask(agent, { title: 'Pay the rent', day: day(2) });
  const stranger = await newUser();
  await addTask(stranger.agent, { title: 'Pay the rent!', day: day(1) });
  // Once it is done, it can be planned again.
  const gym = await addTask(agent, { title: 'Gym' });
  await agent.patch(`/api/tasks/${gym.id}/move`).send({ status: 'done' }).expect(200);
  await addTask(agent, { title: 'Gym' });
  expect(first.title).toBe('Pay the rent!');
});

test('bad input is explained field by field', async () => {
  const { agent } = await newUser();
  const { body } = await agent
    .post('/api/tasks')
    .send({ title: ' ', due: '2026-02-30', priority: 'urgent', time: '25:00' })
    .expect(400);
  expect(Object.keys(body.error.fields).sort()).toEqual(['due', 'priority', 'time', 'title']);
  const noDay = await agent.post('/api/tasks').send({ title: 'Call', time: '09:00' }).expect(400);
  expect(noDay.body.error.fields.time).toMatch(/Pick a day/);
  await agent.get('/api/tasks/not-an-id').expect(404);
});

test('moving a task off a day that has come counts that day as missed', async () => {
  const { agent } = await newUser();
  const missed = async (id: string) => (await agent.get(`/api/tasks/${id}`)).body.task.missedDays;
  const change = (id: string, fields: object) => agent.patch(`/api/tasks/${id}`).send(fields).expect(200);

  const task = await addTask(agent, { day: day(0), time: '09:00' });
  await change(task.id, { day: day(1) });
  expect(await missed(task.id)).toEqual([day(0)]);
  // A future day can be changed freely.
  await change(task.id, { day: day(4) });
  expect(await missed(task.id)).toEqual([day(0)]);
  // Planned there again, so it is not missed.
  await change(task.id, { day: day(0) });
  expect(await missed(task.id)).toEqual([]);

  // Taking the day away also drops the time.
  const { body } = await change(task.id, { day: null });
  expect(body.task).toMatchObject({ day: null, time: '', missedDays: [day(0)] });

  const finished = await addTask(agent, { day: day(-1) });
  await agent.patch(`/api/tasks/${finished.id}/move`).send({ status: 'done' }).expect(200);
  await change(finished.id, { day: day(1) });
  expect(await missed(finished.id)).toEqual([]);
});

test('search and filters combine', async () => {
  const { agent } = await newUser();
  await addTask(agent, { title: 'Write (blue) report', tags: ['Work', 'work ', 'writing'], priority: 'high', day: '2030-05-09', due: '2030-05-10' });
  await addTask(agent, { title: 'Write invoice', tags: ['money'], due: '2030-06-10', status: 'doing' });
  await addTask(agent, { title: 'Water plants' });
  const find = async (query: Record<string, unknown>) =>
    (await agent.get('/api/tasks').query(query).expect(200)).body.tasks.map((task: { title: string }) => task.title).sort();
  expect(await find({ q: 'report write' })).toEqual(['Write (blue) report']);
  expect(await find({ q: '(blue' })).toEqual(['Write (blue) report']);
  expect(await find({ q: '.*' })).toEqual([]);
  expect(await find({ status: ['todo', 'doing'], q: 'write' })).toEqual(['Write (blue) report', 'Write invoice']);
  expect(await find({ tag: 'work' })).toEqual(['Write (blue) report']);
  expect(await find({ priority: 'high' })).toEqual(['Write (blue) report']);
  expect(await find({ dueFrom: '2030-05-11', dueTo: '2030-12-31' })).toEqual(['Write invoice']);
  expect(await find({ noDue: 'true' })).toEqual(['Water plants']);
  expect(await find({ dayFrom: '2030-05-01', dayTo: '2030-05-09' })).toEqual(['Write (blue) report']);
  expect(await find({ noDay: 'true' })).toEqual(['Water plants', 'Write invoice']);
  await agent.get('/api/tasks').query({ 'q[$ne]': 'x' }).expect(200);
  expect((await agent.get('/api/tasks/tags')).body.tags).toEqual(['money', 'work', 'writing']);
});

test('archiving hides a card, and restoring brings it back', async () => {
  const { agent } = await newUser();
  const task = await addTask(agent);
  await agent.patch(`/api/tasks/${task.id}`).send({ archived: true }).expect(200);
  expect(await column(agent, 'todo')).toEqual([]);
  await agent.patch(`/api/tasks/${task.id}/move`).send({ status: 'done' }).expect(409);
  expect((await agent.get('/api/tasks').query({ archived: 'true' })).body.tasks).toHaveLength(1);
  await agent.patch(`/api/tasks/${task.id}`).send({ archived: false }).expect(200);
  expect(await column(agent, 'todo')).toEqual([task.title]);
});

test('an export can be imported into another account unchanged', async () => {
  const first = await newUser();
  const second = await newUser();
  await addTask(first.agent, {
    title: '=SUM(A1) café, "quotes"',
    notes: 'Line one\nLine two',
    tags: ['a', 'b'],
    day: '2030-01-01',
    time: '09:30',
    due: '2030-01-02',
    place: 'Office',
    status: 'doing',
  });
  const { text } = await first.agent.get('/api/tasks/export.csv').expect(200).expect('Content-Type', /csv/);
  expect(text).toContain("'=SUM(A1)");

  const check = await second.agent.post('/api/tasks/import').send({ csv: text, dryRun: true }).expect(200);
  expect(check.body).toEqual({ ready: 1, duplicates: 0, errors: [], imported: 0 });
  await second.agent.post('/api/tasks/import').send({ csv: text }).expect(200);
  const again = await second.agent.post('/api/tasks/import').send({ csv: text }).expect(200);
  expect(again.body).toMatchObject({ ready: 0, duplicates: 1, imported: 0 });
  const [copy] = (await second.agent.get('/api/tasks')).body.tasks;
  expect(copy).toMatchObject({ title: '=SUM(A1) café, "quotes"', tags: ['a', 'b'], day: '2030-01-01', time: '09:30', due: '2030-01-02', place: 'Office', status: 'doing' });
  expect((await second.agent.get(`/api/tasks/${copy.id}`)).body.task.notes).toBe('Line one\nLine two');
});

test('an import keeps good rows in file order and reports bad ones by row number', async () => {
  const { agent } = await newUser();
  const csv = ['Task,Stage,Date,Start Time', 'One,To do,2030-01-01,9:00', 'Two,Ghosted,,', ',todo,,', 'Three,todo,,', 'one,todo,2030-01-01,', 'Four,todo,,10:00'].join('\n');
  const { body } = await agent.post('/api/tasks/import').send({ csv }).expect(200);
  expect(body).toMatchObject({ imported: 2, duplicates: 1 });
  expect(body.errors.map(({ row }: { row: number }) => row)).toEqual([3, 4, 7]);
  expect(await column(agent, 'todo')).toEqual(['One', 'Three']);
  const broken = await agent.post('/api/tasks/import').send({ csv: 'name_,thing\na,b' }).expect(400);
  expect(broken.body.error.message).toMatch(/"title"/);
});
