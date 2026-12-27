import { DateTime } from 'luxon';
import { isClosed, type Status } from '../lib/constants.js';

export interface AnalyticsInput {
  status: Status;
  tags?: string[];
  archivedAt?: Date | null;
  statusHistory: { from?: Status | null; to: Status; at: Date }[];
}

const DAY = 86_400_000;
const WEEKS = 12;

/** When a task that is done now was last finished, so a tick that was taken back does not count. */
export const doneAt = ({ status, statusHistory }: AnalyticsInput) =>
  status === 'done' ? statusHistory.findLast((step) => step.to === 'done')?.at : undefined;

export function computeAnalytics(tasks: AnalyticsInput[], zone: string, now = new Date()) {
  const thisWeek = DateTime.fromJSDate(now, { zone }).startOf('week');
  const perWeek = Array.from({ length: WEEKS }, (_, index) => ({
    weekStart: thisWeek.minus({ weeks: WEEKS - 1 - index }).toISODate()!,
    count: 0,
  }));
  const weekIndex = new Map(perWeek.map(({ weekStart }, index) => [weekStart, index]));
  const stays = new Map<Status, number[]>();
  const tags = new Map<string, { total: number; done: number }>();
  let open = 0;
  let done = 0;

  for (const task of tasks) {
    if (!task.archivedAt && !isClosed(task.status)) open += 1;

    const finished = doneAt(task);
    if (finished) {
      done += 1;
      const week = weekIndex.get(DateTime.fromJSDate(finished, { zone }).startOf('week').toISODate()!);
      if (week !== undefined) perWeek[week]!.count += 1;
    }

    // Dropped tasks were given up on, so they do not count against a tag.
    if (task.status !== 'dropped') {
      for (const tag of task.tags?.length ? task.tags : ['No tag']) {
        const entry = tags.get(tag) ?? { total: 0, done: 0 };
        entry.total += 1;
        if (finished) entry.done += 1;
        tags.set(tag, entry);
      }
    }

    task.statusHistory.forEach(({ to, at }, index) => {
      const next = task.statusHistory[index + 1];
      const length = next ? next.at.getTime() - at.getTime() : 0;
      if (length > 0) stays.set(to, [...(stays.get(to) ?? []), length]);
    });
  }

  return {
    totals: { tracked: tasks.length, open, done },
    perWeek,
    statusTimes: (['todo', 'doing', 'waiting'] as const).map((status) => {
      const lengths = stays.get(status) ?? [];
      const total = lengths.reduce((sum, length) => sum + length, 0);
      return { status, averageDays: lengths.length ? total / lengths.length / DAY : null, moves: lengths.length };
    }),
    tags: [...tags]
      .map(([tag, counts]) => ({ tag, ...counts, doneRate: counts.done / counts.total }))
      .sort((a, b) => b.total - a.total || b.done - a.done || a.tag.localeCompare(b.tag)),
  };
}
