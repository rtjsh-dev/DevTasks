/*
 * The rules of the focus timer, without a clock or storage of their own. The time left always comes from a saved
 * end time, so a slowed-down background tab, a reload or a closed laptop does not put it off.
 */

export const MODES = ['focus', 'short', 'long'] as const;
export type Mode = (typeof MODES)[number];
export const MODE_LABELS: Record<Mode, string> = { focus: 'Focus', short: 'Short break', long: 'Long break' };

/** Lengths in minutes. */
export type Lengths = Record<Mode, number>;
export interface TimerSettings extends Lengths {
  sound: boolean;
  /** Goes straight on from a session to the break, and back. */
  autoStart: boolean;
}

/** A long break follows this many finished focus sessions. */
export const SESSIONS_PER_ROUND = 4;
/** A session stopped sooner than this was a false start, and is not kept. */
const MIN_SECONDS = 60;

export interface FocusTask {
  id: string;
  title: string;
}

export interface Timer {
  mode: Mode;
  status: 'idle' | 'running' | 'paused';
  /** Given at the start. Also tells other tabs that they show the same session. */
  sessionId: string | null;
  startedAt: number | null;
  /** Only while running. */
  endsAt: number | null;
  /** Right while idle or paused. Use `remainingAt` to read the time left. */
  remaining: number;
  total: number;
  /** Focus sessions finished since the last long break. */
  finished: number;
  task: FocusTask | null;
}

/** What the server keeps of a focus session. */
export interface SessionRecord {
  id: string;
  taskId: string | null;
  startedAt: string;
  seconds: number;
  completed: boolean;
}

export interface Step {
  timer: Timer;
  record: SessionRecord | null;
}

function idle(mode: Mode, lengths: Lengths, finished: number, task: FocusTask | null): Timer {
  const total = lengths[mode] * 60_000;
  return { mode, status: 'idle', sessionId: null, startedAt: null, endsAt: null, remaining: total, total, finished, task };
}

export const newTimer = (lengths: Lengths) => idle('focus', lengths, 0, null);

export function remainingAt({ status, endsAt, remaining, total }: Timer, now: number) {
  if (status !== 'running' || endsAt === null) return remaining;
  return Math.min(total, Math.max(0, endsAt - now));
}

export const isDue = (timer: Timer, now: number) => timer.status === 'running' && remainingAt(timer, now) === 0;

/** Starts a session, or goes on with a paused one. */
export function start(timer: Timer, now: number, newId: string): Timer {
  if (timer.status === 'running') return timer;
  return {
    ...timer,
    status: 'running',
    sessionId: timer.sessionId ?? newId,
    startedAt: timer.startedAt ?? now,
    endsAt: now + timer.remaining,
    // Focusing again instead of taking the long break begins a new round.
    finished: timer.mode === 'focus' && timer.finished >= SESSIONS_PER_ROUND ? 0 : timer.finished,
  };
}

export function pause(timer: Timer, now: number): Timer {
  if (timer.status !== 'running') return timer;
  return { ...timer, status: 'paused', remaining: remainingAt(timer, now), endsAt: null };
}

function toRecord(timer: Timer, now: number, completed: boolean): SessionRecord | null {
  const { mode, sessionId, startedAt, total, task } = timer;
  if (mode !== 'focus' || sessionId === null || startedAt === null) return null;
  const seconds = Math.round((completed ? total : total - remainingAt(timer, now)) / 1000);
  if (!completed && seconds < MIN_SECONDS) return null;
  return { id: sessionId, taskId: task?.id ?? null, startedAt: new Date(startedAt).toISOString(), seconds, completed };
}

function next({ mode, finished, task }: Timer, lengths: Lengths, completed: boolean): Timer {
  if (mode !== 'focus') return idle('focus', lengths, mode === 'long' ? 0 : finished, task);
  const count = finished + (completed ? 1 : 0);
  return idle(count >= SESSIONS_PER_ROUND ? 'long' : 'short', lengths, count, task);
}

export const complete = (timer: Timer, lengths: Lengths, now: number): Step => ({
  timer: next(timer, lengths, true),
  record: toRecord(timer, now, true),
});

/** Goes on early. A skipped focus session does not count towards the long break. */
export const skip = (timer: Timer, lengths: Lengths, now: number): Step => ({
  timer: next(timer, lengths, false),
  record: toRecord(timer, now, false),
});

export const reset = (timer: Timer, lengths: Lengths, now: number): Step => ({
  timer: idle(timer.mode, lengths, timer.finished, timer.task),
  record: toRecord(timer, now, false),
});

/** Only between sessions. */
export const chooseMode = (timer: Timer, mode: Mode, lengths: Lengths) =>
  timer.status === 'idle' ? idle(mode, lengths, timer.finished, timer.task) : timer;

/** New lengths count at once between sessions, and otherwise from the next one. */
export const applyLengths = (timer: Timer, lengths: Lengths) =>
  timer.status === 'idle' && timer.total !== lengths[timer.mode] * 60_000 ? chooseMode(timer, timer.mode, lengths) : timer;

/** "24:59". Part seconds round up, so it reaches 00:00 only at the end. */
export function clock(milliseconds: number) {
  const seconds = Math.ceil(milliseconds / 1000);
  return [Math.floor(seconds / 60), seconds % 60].map((part) => String(part).padStart(2, '0')).join(':');
}

/** "25 min", "1 h 30 min" */
export function duration(seconds: number) {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return [`${Math.floor(minutes / 60)} h`, minutes % 60 && `${minutes % 60} min`].filter(Boolean).join(' ');
}

const isNumber = (value: unknown) => typeof value === 'number' && Number.isFinite(value);

/** Checks a timer read back from storage. */
export function isTimer(value: unknown): value is Timer {
  if (typeof value !== 'object' || value === null) return false;
  const { mode, status, sessionId, startedAt, endsAt, remaining, total, finished, task } = value as Record<string, unknown>;
  const { id, title } = (task ?? {}) as Record<string, unknown>;
  return (
    MODES.includes(mode as Mode) &&
    ['idle', 'running', 'paused'].includes(status as string) &&
    [remaining, total, finished].every(isNumber) &&
    (task === null || (typeof id === 'string' && typeof title === 'string')) &&
    (status === 'idle' || (typeof sessionId === 'string' && isNumber(startedAt))) &&
    (status !== 'running' || isNumber(endsAt))
  );
}
