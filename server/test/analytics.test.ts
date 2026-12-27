import { expect, test } from 'vitest';
import type { Status } from '../src/lib/constants.js';
import { computeAnalytics } from '../src/services/analytics.js';

const NOW = new Date('2026-06-17T12:00:00Z'); // A Wednesday.
const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000);
const task = (tags: string[], ...steps: [Status, number][]) => ({
  tags,
  status: steps.at(-1)![0],
  statusHistory: steps.map(([to, days], index) => ({ from: steps[index - 1]?.[0] ?? null, to, at: ago(days) })),
});

test('totals and tags count what is done now', () => {
  const result = computeAnalytics(
    [
      task(['home'], ['todo', 5]),
      task(['home'], ['todo', 5], ['done', 1]),
      // Ticked off and then taken back: not done.
      task(['work'], ['todo', 9], ['done', 8], ['todo', 7]),
      task(['work'], ['todo', 9], ['dropped', 7]),
      task([], ['done', 2]),
    ],
    'UTC',
    NOW,
  );
  expect(result.totals).toEqual({ tracked: 5, open: 2, done: 2 });
  expect(result.tags).toEqual([
    { tag: 'home', total: 2, done: 1, doneRate: 0.5 },
    { tag: 'No tag', total: 1, done: 1, doneRate: 1 },
    { tag: 'work', total: 1, done: 0, doneRate: 0 },
  ]);
});

test('average time uses finished stays only', () => {
  const { statusTimes } = computeAnalytics(
    [task([], ['todo', 10], ['doing', 6]), task([], ['todo', 10], ['doing', 8], ['done', 2])],
    'UTC',
    NOW,
  );
  expect(statusTimes).toEqual([
    { status: 'todo', averageDays: 3, moves: 2 },
    { status: 'doing', averageDays: 6, moves: 1 },
    { status: 'waiting', averageDays: null, moves: 0 },
  ]);
});

test('weeks start on Monday in the user’s time zone', () => {
  // Sunday 20:00 UTC is already Monday in Kathmandu.
  const sunday = [{ status: 'done' as const, statusHistory: [{ to: 'done' as const, at: new Date('2026-06-14T20:00:00Z') }] }];
  const lastTwo = (zone: string) => computeAnalytics(sunday, zone, NOW).perWeek.slice(-2);
  expect(lastTwo('Asia/Kathmandu')).toEqual([{ weekStart: '2026-06-08', count: 0 }, { weekStart: '2026-06-15', count: 1 }]);
  expect(lastTwo('UTC')).toEqual([{ weekStart: '2026-06-08', count: 1 }, { weekStart: '2026-06-15', count: 0 }]);
});

test('an empty account gives zeros, not errors', () => {
  const result = computeAnalytics([], 'UTC', NOW);
  expect(result.perWeek).toHaveLength(12);
  expect(result.totals).toEqual({ tracked: 0, open: 0, done: 0 });
  expect(result.tags).toEqual([]);
});
