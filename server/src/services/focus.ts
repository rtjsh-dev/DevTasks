import { DateTime } from 'luxon';
import type { z } from 'zod';
import { todayIn } from '../lib/dates.js';
import { FocusSession } from '../models/focus-session.js';
import { Task } from '../models/task.js';
import type { UserDoc } from '../models/user.js';
import type { createFocusSessionBody } from '../schemas.js';

export interface FocusDay {
  /** YYYY-MM-DD in the user's time zone. */
  day: string;
  seconds: number;
  completed: number;
}

const RECENT = 8;

/** Saves a session once, however often it is sent. If its task is gone, the time still counts. */
export async function saveFocusSession(user: UserDoc, { id, taskId, ...fields }: z.output<typeof createFocusSessionBody>) {
  const task = taskId ? await Task.findOne({ _id: taskId, userId: user._id }).select('title') : null;
  const key = { userId: user._id, sessionId: id };
  return FocusSession.findOneAndUpdate(
    key,
    { $setOnInsert: { ...fields, taskId: task?._id ?? null, title: task?.title ?? '' } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  ).orFail();
}

/** The streak counts days in a row with a finished session. A day that has only just begun does not break it. */
export function summarizeFocus(days: FocusDay[], today: string) {
  const byDay = new Map(days.map((entry) => [entry.day, entry]));
  const daysAgo = (count: number): FocusDay => {
    const day = DateTime.fromISO(today, { zone: 'utc' }).minus({ days: count }).toISODate()!;
    return byDay.get(day) ?? { day, seconds: 0, completed: 0 };
  };
  const first = daysAgo(0).completed ? 0 : 1;
  let streak = 0;
  while (daysAgo(first + streak).completed) streak += 1;
  return { today: daysAgo(0), week: [6, 5, 4, 3, 2, 1, 0].map(daysAgo), streak };
}

export async function focusOverview(user: UserDoc, today = todayIn(user.timeZone)) {
  const [days, recent] = await Promise.all([
    FocusSession.aggregate<FocusDay>([
      { $match: { userId: user._id } },
      {
        $group: {
          _id: { $dateToString: { date: '$startedAt', format: '%Y-%m-%d', timezone: user.timeZone } },
          seconds: { $sum: '$seconds' },
          completed: { $sum: { $cond: ['$completed', 1, 0] } },
        },
      },
      { $project: { _id: 0, day: '$_id', seconds: 1, completed: 1 } },
    ]),
    FocusSession.find({ userId: user._id }).sort({ startedAt: -1 }).limit(RECENT),
  ]);
  return { ...summarizeFocus(days, today), recent };
}

export async function focusOnTask(userId: UserDoc['_id'], taskId: UserDoc['_id']) {
  const [total] = await FocusSession.aggregate<{ seconds: number; sessions: number }>([
    { $match: { userId, taskId } },
    { $group: { _id: null, seconds: { $sum: '$seconds' }, sessions: { $sum: 1 } } },
    { $project: { _id: 0 } },
  ]);
  return total ?? { seconds: 0, sessions: 0 };
}
