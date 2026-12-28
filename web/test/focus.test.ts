import { describe, expect, test } from 'vitest';
import { applyLengths, chooseMode, clock, complete, duration, isDue, isTimer, newTimer, pause, remainingAt, reset, skip, start, type Timer } from '@/lib/focus';

const LENGTHS = { focus: 25, short: 5, long: 15 };
const NOW = Date.UTC(2026, 0, 5, 9);
const MIN = 60_000;
const running = () => start(newTimer(LENGTHS), NOW, 'a');

describe('time left', () => {
  test('comes from the end time, however long the tab slept', () => {
    expect(remainingAt(running(), NOW + 10 * MIN)).toBe(15 * MIN);
    expect(isDue(running(), NOW + 25 * MIN - 1)).toBe(false);
    expect(isDue(running(), NOW + 90 * MIN)).toBe(true);
  });
  test('is never more than the session, even if the clock is set back', () => {
    expect(remainingAt(running(), NOW - 60 * MIN)).toBe(25 * MIN);
  });
  test('stands still while paused, and goes on as the same session', () => {
    const paused = pause(running(), NOW + 5 * MIN);
    expect(remainingAt(paused, NOW + 500 * MIN)).toBe(20 * MIN);
    const resumed = start(paused, NOW + 500 * MIN, 'b');
    expect(resumed).toMatchObject({ sessionId: 'a', startedAt: NOW });
    expect(remainingAt(resumed, NOW + 501 * MIN)).toBe(19 * MIN);
  });
});

test('every fourth session is followed by a long break', () => {
  let timer = newTimer(LENGTHS);
  const modes = Array.from({ length: 16 }, (_, index) => {
    const { mode } = timer;
    timer = complete(start(timer, NOW, `${index}`), LENGTHS, NOW).timer;
    return mode;
  });
  const round = ['focus', 'short', 'focus', 'short', 'focus', 'short', 'focus', 'long'];
  expect(modes).toEqual([...round, ...round]);
});

test('a skipped session does not count towards the long break', () => {
  expect(skip({ ...newTimer(LENGTHS), finished: 3 }, LENGTHS, NOW).timer).toMatchObject({ mode: 'short', finished: 3 });
});

test('choosing focus instead of the long break begins a new round', () => {
  const again = chooseMode({ ...newTimer(LENGTHS), mode: 'long', finished: 4 }, 'focus', LENGTHS);
  expect(complete(start(again, NOW, 'a'), LENGTHS, NOW).timer).toMatchObject({ mode: 'short', finished: 1 });
});

describe('what is kept', () => {
  test('a finished session counts in full, even when noticed late', () => {
    const timer = { ...running(), task: { id: 't1', title: 'Essay' } };
    expect(complete(timer, LENGTHS, NOW + 300 * MIN).record).toEqual({ id: 'a', taskId: 't1', startedAt: '2026-01-05T09:00:00.000Z', seconds: 1500, completed: true });
  });
  test('a stopped one counts without its pauses', () => {
    const resumed = start(pause(running(), NOW + 5 * MIN), NOW + 60 * MIN, 'b');
    expect(reset(resumed, LENGTHS, NOW + 63 * MIN).record).toMatchObject({ seconds: 480, completed: false });
  });
  test('false starts, breaks and sessions that never began are left out', () => {
    expect(skip(running(), LENGTHS, NOW + 30_000).record).toBeNull();
    expect(skip(newTimer(LENGTHS), LENGTHS, NOW).record).toBeNull();
    const rest = start(chooseMode(newTimer(LENGTHS), 'short', LENGTHS), NOW, 'a');
    expect(complete(rest, LENGTHS, NOW + 5 * MIN).record).toBeNull();
  });
});

test('new lengths leave a session that is going alone', () => {
  const longer = { ...LENGTHS, focus: 50 };
  const timer = running();
  expect(applyLengths(timer, longer)).toBe(timer);
  expect(applyLengths(newTimer(LENGTHS), longer).total).toBe(50 * MIN);
});

test('a saved timer is read back, and a damaged one is refused', () => {
  const saved: unknown = JSON.parse(JSON.stringify(running()));
  expect(isTimer(saved)).toBe(true);
  expect(remainingAt(saved as Timer, NOW + 7 * MIN)).toBe(18 * MIN);
  const timer = newTimer(LENGTHS);
  for (const bad of [null, 'x', {}, { ...timer, mode: 'nap' }, { ...timer, status: 'running' }, { ...timer, task: {} }]) expect(isTimer(bad)).toBe(false);
});

test('times read well', () => {
  expect([25 * MIN, 59_001, 180 * MIN, 0].map(clock)).toEqual(['25:00', '01:00', '180:00', '00:00']);
  expect([0, 1500, 3600, 5400].map(duration)).toEqual(['0 min', '25 min', '1 h', '1 h 30 min']);
});
