import { DateTime } from 'luxon';
import mongoose from 'mongoose';
import { beforeEach, expect, test, vi } from 'vitest';
import { Reminder } from '../src/models/reminder.js';
import * as mail from '../src/services/mail.js';
import { processDueReminders } from '../src/services/reminders.js';
import { addTask, newUser, useDatabase, type Agent } from './helpers.js';

useDatabase();
beforeEach(async () => {
  await Reminder.deleteMany({});
});

const ZONE = 'Asia/Kathmandu';
const day = (offset: number) => DateTime.now().setZone(ZONE).plus({ days: offset });
const list = async (agent: Agent) => (await agent.get('/api/reminders').expect(200)).body.reminders;

test('a due date reminder is set for 9:00 the day before, in the user’s time zone', async () => {
  const { agent } = await newUser();
  await addTask(agent, { due: day(5).toISODate() });
  const [reminder] = await list(agent);
  expect(reminder).toMatchObject({ type: 'deadline', status: 'scheduled' });
  expect(DateTime.fromISO(reminder.dueAt).toMillis()).toBe(day(4).startOf('day').set({ hour: 9 }).toMillis());
});

test('a start time gets a reminder 15 minutes before, and a time that has passed does not', async () => {
  const { agent } = await newUser();
  await addTask(agent, { day: day(2).toISODate(), time: '14:00' });
  await addTask(agent, { day: day(-2).toISODate(), time: '14:00' });
  const reminders = await list(agent);
  expect(reminders.map(({ type }: { type: string }) => type)).toEqual(['start']);
  expect(DateTime.fromISO(reminders[0].dueAt).toMillis()).toBe(day(2).startOf('day').set({ hour: 13, minute: 45 }).toMillis());
  expect(reminders[0].title).toMatch(/^14:00 /);
});

test('reminders follow the task as it changes', async () => {
  const { agent } = await newUser();
  const task = await addTask(agent, { due: day(5).toISODate() });
  await agent.patch(`/api/tasks/${task.id}`).send({ due: day(8).toISODate() }).expect(200);
  expect(DateTime.fromISO((await list(agent))[0].dueAt).setZone(ZONE).toISODate()).toBe(day(7).toISODate());

  await agent.patch(`/api/tasks/${task.id}/move`).send({ status: 'waiting' }).expect(200);
  const waiting = (await list(agent)).find(({ type }: { type: string }) => type === 'waiting');
  expect(DateTime.fromISO(waiting.dueAt).setZone(ZONE).toISODate()).toBe(day(3).toISODate());

  await agent.patch(`/api/tasks/${task.id}/move`).send({ status: 'done' }).expect(200);
  expect(await list(agent)).toEqual([]);
});

test('a due reminder notifies and emails exactly once, even when two servers run', async () => {
  const send = vi.spyOn(mail, 'sendMail').mockResolvedValue();
  const { agent, email } = await newUser();
  const task = await addTask(agent, { title: 'Pay the rent', due: day(3).toISODate() });
  await processDueReminders();
  expect((await agent.get('/api/notifications')).body.unread).toBe(0);

  const later = day(3).toJSDate();
  await Promise.all([processDueReminders(later), processDueReminders(later)]);
  await processDueReminders(later);
  const { notifications, unread } = (await agent.get('/api/notifications')).body;
  expect(unread).toBe(1);
  expect(notifications[0]).toMatchObject({ title: 'Due: Pay the rent', taskId: task.id });
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0]![0]).toMatchObject({ to: email, subject: 'Due: Pay the rent', action: { url: `http://localhost:3000/tasks/${task.id}` } });
  send.mockRestore();
});

test('reminders left by the job tracker are never sent', async () => {
  const send = vi.spyOn(mail, 'sendMail').mockResolvedValue();
  const { id } = await newUser();
  const old = mongoose.connection.collection('reminders');
  await old.insertOne({ userId: new mongoose.Types.ObjectId(id), status: 'scheduled', dueAt: new Date(0), title: 'Old', email: 'pending' });
  expect(await processDueReminders()).toEqual({ notified: 0, emailed: 0 });
  expect(send).not.toHaveBeenCalled();
  send.mockRestore();
});

test('a failed email is tried again, up to three times', async () => {
  const send = vi.spyOn(mail, 'sendMail').mockRejectedValue(new Error('mail server down'));
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { agent } = await newUser();
  await addTask(agent, { due: day(1).toISODate() });
  for (let run = 0; run < 5; run += 1) await processDueReminders(day(1).toJSDate());
  expect(send).toHaveBeenCalledTimes(3);
  expect((await Reminder.findOne())!.email).toBe('failed');
  send.mockRestore();
  log.mockRestore();
});

test('turning both channels off sends nothing', async () => {
  const send = vi.spyOn(mail, 'sendMail').mockResolvedValue();
  const { agent } = await newUser();
  await agent.patch('/api/me').send({ prefs: { emailReminders: false, inAppReminders: false } }).expect(200);
  await addTask(agent, { due: day(1).toISODate() });
  await processDueReminders(day(1).toJSDate());
  expect((await agent.get('/api/notifications')).body.notifications).toEqual([]);
  expect(send).not.toHaveBeenCalled();
  expect((await list(agent))[0].status).toBe('due');
  send.mockRestore();
});

test('a snooze survives later edits, and done reminders stay done', async () => {
  const { agent } = await newUser();
  const task = await addTask(agent, { status: 'waiting' });
  const [reminder] = await list(agent);
  const snoozeUntil = day(20).toUTC().toISO();
  await agent.patch(`/api/reminders/${reminder.id}`).send({ snoozeUntil }).expect(200);
  await agent.patch(`/api/tasks/${task.id}`).send({ notes: 'Called them', title: 'New title' }).expect(200);
  const [snoozed] = await list(agent);
  expect(DateTime.fromISO(snoozed.dueAt).toMillis()).toBe(DateTime.fromISO(snoozeUntil!).toMillis());
  expect(snoozed.title).toContain('New title');

  await agent.patch(`/api/reminders/${reminder.id}`).send({ status: 'done' }).expect(200);
  await agent.patch(`/api/tasks/${task.id}`).send({ notes: 'Again' }).expect(200);
  expect((await list(agent)).map(({ status }: { status: string }) => status)).toEqual(['done']);
  await agent.patch(`/api/reminders/${reminder.id}`).send({ snoozeUntil: '2020-01-01T00:00:00Z' }).expect(400);
});

test('changing the time zone or lead time moves reminders that have not gone off', async () => {
  const { agent } = await newUser();
  await addTask(agent, { due: day(9).toISODate() });
  await agent.patch('/api/me').send({ timeZone: 'America/New_York', prefs: { deadlineLeadDays: 3 } }).expect(200);
  const [reminder] = await list(agent);
  const expected = DateTime.fromISO(day(9).toISODate()!, { zone: 'America/New_York' }).minus({ days: 3 }).set({ hour: 9 });
  expect(DateTime.fromISO(reminder.dueAt).toMillis()).toBe(expected.toMillis());
});
