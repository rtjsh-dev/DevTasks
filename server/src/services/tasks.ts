import type { z } from 'zod';
import { CLOSED, isClosed, MAX_TASKS, type Status } from '../lib/constants.js';
import { todayIn } from '../lib/dates.js';
import { HttpError, notFound } from '../lib/errors.js';
import { escapeRegex, titleKey } from '../lib/normalize.js';
import { FocusSession } from '../models/focus-session.js';
import { Notification } from '../models/notification.js';
import { Reminder } from '../models/reminder.js';
import { Task, type TaskDoc } from '../models/task.js';
import type { UserDoc } from '../models/user.js';
import type { createTaskBody, listQuery, moveBody, updateTaskBody } from '../schemas.js';
import { fromCsv } from './csv.js';
import { syncReminders } from './reminders.js';

const GAP = 1024;
const MIN_GAP = 1e-6;

type UserId = UserDoc['_id'];

/** The only way routes load a task: the owner is always part of the query. */
export async function findOwned(userId: UserId, id: string): Promise<TaskDoc> {
  const task = await Task.findOne({ _id: id, userId });
  if (!task) throw notFound('Task');
  return task;
}

/** A range of YYYY-MM-DD dates, or the tasks that have none. */
function dates(from: string | undefined, to: string | undefined, none: string | undefined) {
  if (none) return null;
  if (!from && !to) return undefined;
  return { $ne: null, ...(from && { $gte: from }), ...(to && { $lte: to }) };
}

export function listTasks(userId: UserId, query: z.output<typeof listQuery>) {
  const filter: Record<string, unknown> = { userId };
  if (query.archived !== 'all') filter.archivedAt = query.archived === 'true' ? { $ne: null } : null;
  if (query.status) filter.status = { $in: query.status };
  if (query.tag) filter.tags = { $all: query.tag };
  if (query.priority) filter.priority = { $in: query.priority };
  const day = dates(query.dayFrom, query.dayTo, query.noDay);
  if (day !== undefined) filter.day = day;
  const due = dates(query.dueFrom, query.dueTo, query.noDue);
  if (due !== undefined) filter.due = due;
  if (query.q) {
    // Every word must appear in the title, in any order.
    filter.$and = query.q.split(/\s+/).map((word) => ({ title: new RegExp(escapeRegex(word), 'i') }));
  }
  return Task.find(filter).sort({ position: 1, _id: 1 }).select('-notes -people -statusHistory -missedDays');
}

/** Open tasks with the same title planned for the same day. A finished one does not count: it may be time to do it again. */
export function findDuplicates(userId: UserId, task: { title: string; day?: string | null }) {
  return Task.find({
    userId,
    titleKey: titleKey(task.title),
    day: task.day ?? null,
    status: { $nin: CLOSED },
    archivedAt: null,
  }).limit(5);
}

async function assertRoom(userId: UserId, adding: number) {
  const count = await Task.countDocuments({ userId });
  if (count + adding > MAX_TASKS) {
    throw new HttpError(409, 'limit_reached', `An account can hold ${MAX_TASKS.toLocaleString('en')} tasks. Delete some old ones first.`);
  }
}

async function topPosition(userId: UserId, status: Status) {
  const first = await Task.findOne({ userId, status, archivedAt: null }).sort({ position: 1 }).select('position');
  return first ? first.position - GAP : 0;
}

export async function createTask(user: UserDoc, body: z.output<typeof createTaskBody>) {
  const { allowDuplicate, ...fields } = body;
  if (!allowDuplicate && !isClosed(fields.status)) {
    const matches = await findDuplicates(user._id, fields);
    if (matches.length) {
      throw new HttpError(409, 'duplicate', 'You already have this task.', {
        duplicates: matches.map(({ id, title, day, status }) => ({ id, title, day, status })),
      });
    }
  }
  await assertRoom(user._id, 1);
  const now = new Date();
  const task = await Task.create({
    ...fields,
    userId: user._id,
    position: await topPosition(user._id, fields.status),
    statusChangedAt: now,
    statusHistory: [{ from: null, to: fields.status, at: now }],
  });
  await syncReminders(task, user);
  return task;
}

/** Keeps a note of a day the task is moved away from without being done, so the day still counts it. */
function recordDayChange(task: TaskDoc, next: string | null, today: string) {
  const previous = task.day;
  const missed = new Set(task.missedDays);
  if (previous && previous <= today && !isClosed(task.status) && (next === null || next > previous)) missed.add(previous);
  // Planned there again, so it is not missed any more.
  if (next) missed.delete(next);
  task.set('missedDays', [...missed].sort());
}

export async function updateTask(user: UserDoc, id: string, body: z.output<typeof updateTaskBody>) {
  const task = await findOwned(user._id, id);
  const { archived, ...fields } = body;
  if (fields.day !== undefined && fields.day !== task.day) recordDayChange(task, fields.day, todayIn(user.timeZone));
  // Without a day there is nothing to start at.
  if (fields.day === null && fields.time === undefined) fields.time = '';
  task.set(fields);
  if (archived !== undefined && archived !== Boolean(task.archivedAt)) {
    task.archivedAt = archived ? new Date() : null;
    if (!archived) task.position = await topPosition(user._id, task.status);
  }
  await task.save();
  await syncReminders(task, user);
  return task;
}

/** Places a card in a column, directly before `beforeId`, or last when that is null or no longer there. */
export async function moveTask(user: UserDoc, id: string, { status, beforeId }: z.output<typeof moveBody>) {
  const task = await findOwned(user._id, id);
  if (task.archivedAt) throw new HttpError(409, 'archived', 'Restore this task before moving it.');

  const column = await Task.find({ userId: user._id, status, archivedAt: null, _id: { $ne: task._id } })
    .sort({ position: 1, _id: 1 })
    .select('position')
    .lean();
  const found = beforeId ? column.findIndex((other) => String(other._id) === beforeId) : -1;
  const index = found === -1 ? column.length : found;
  let previous = column[index - 1]?.position;
  let next = column[index]?.position;

  if (previous !== undefined && next !== undefined && next - previous < MIN_GAP) {
    // The gap is used up: space the whole column out again.
    await Task.bulkWrite(
      column.map((other, order) => ({
        updateOne: { filter: { _id: other._id, userId: user._id }, update: { $set: { position: order * GAP } } },
      })),
    );
    previous = (index - 1) * GAP;
    next = index * GAP;
  }

  if (previous !== undefined && next !== undefined) task.position = (previous + next) / 2;
  else if (previous !== undefined) task.position = previous + GAP;
  else if (next !== undefined) task.position = next - GAP;
  else task.position = 0;

  if (task.status !== status) {
    const now = new Date();
    task.statusHistory.push({ from: task.status, to: status, at: now });
    task.status = status;
    task.statusChangedAt = now;
  }
  await task.save();
  await syncReminders(task, user);
  return task;
}

export async function deleteTask(userId: UserId, id: string) {
  const task = await findOwned(userId, id);
  await Promise.all([
    Reminder.deleteMany({ userId, taskId: task._id }),
    Notification.deleteMany({ userId, taskId: task._id }),
    // The time was still spent, so it stays in the history.
    FocusSession.updateMany({ userId, taskId: task._id }, { taskId: null }),
  ]);
  await task.deleteOne();
}

export async function importTasks(user: UserDoc, csv: string, dryRun: boolean) {
  const { rows, errors } = fromCsv(csv, user.timeZone);
  const existing = await Task.find({ userId: user._id }).select('titleKey day').lean();
  const keyOf = (title: string, day?: string | null) => `${title}|${day ?? ''}`;
  const seen = new Set(existing.map((task) => keyOf(task.titleKey, task.day)));

  const fresh = rows.filter((row) => {
    const key = keyOf(titleKey(row.title), row.day);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  await assertRoom(user._id, fresh.length);
  if (!dryRun && fresh.length) {
    // New rows go above the cards already in each column, in the order of the file.
    const nextPosition = new Map<Status, number>();
    for (const status of new Set(fresh.map((row) => row.status))) {
      const count = fresh.filter((row) => row.status === status).length;
      nextPosition.set(status, (await topPosition(user._id, status)) - (count - 1) * GAP);
    }
    const docs = fresh.map(({ history, allowDuplicate: _, ...fields }) => {
      const position = nextPosition.get(fields.status)!;
      nextPosition.set(fields.status, position + GAP);
      return { ...fields, userId: user._id, position, statusChangedAt: history.at(-1)!.at, statusHistory: history };
    });
    const created = await Task.create(docs, { ordered: true });
    for (const task of created) await syncReminders(task, user);
  }
  return { ready: fresh.length, duplicates: rows.length - fresh.length, errors, imported: dryRun ? 0 : fresh.length };
}
