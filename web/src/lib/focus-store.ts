import { useSyncExternalStore } from 'react';
import { api, ApiError } from './api';
import { playChime, unlockChime } from './chime';
import * as rules from './focus';
import type { FocusTask, Mode, SessionRecord, Step, Timer, TimerSettings } from './focus';

/*
 * The one timer of this browser. It is kept in local storage, so it goes on after a reload and is the same in every tab.
 * Finished sessions wait there too until the server has them.
 */

/** When a session ended longer ago than this, nobody was here: no sound, and the next one does not start by itself. */
const AWAY = 2 * 60_000;

interface Setup {
  userId: string;
  settings: TimerSettings;
  /** A session or break came to its end while someone was here. */
  onEnd: (ended: Mode, next: Mode) => void;
  onSaved: () => void;
  onUnsaved: () => void;
}

let setup: Setup | undefined;
let state: { timer: Timer; now: number } | null = null;
let sending = false;
const listeners = new Set<() => void>();

const timerKey = () => `focus-timer:${setup!.userId}`;
const unsentKey = () => `focus-unsent:${setup!.userId}`;

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    // Storage is blocked or full. The timer still runs in this tab.
    return false;
  }
}

function show(timer: Timer, now = Date.now()) {
  state = { timer, now };
  listeners.forEach((listener) => listener());
}

function save(timer: Timer) {
  write(timerKey(), timer);
  show(timer);
}

const readUnsent = () => {
  const list = read(unsentKey());
  return Array.isArray(list) ? (list as SessionRecord[]) : [];
};
const send = (record: SessionRecord) => api('/focus/sessions', { method: 'POST', body: record });

/** Sends what is waiting, oldest first. The server saves each id once, so sending from two tabs does no harm. */
export async function sendWaiting() {
  if (!setup || sending) return;
  sending = true;
  let saved = false;
  try {
    for (let record = readUnsent()[0]; record; record = readUnsent()[0]) {
      try {
        await send(record);
        saved = true;
      } catch (error) {
        // One that is refused as wrong will never be accepted, so it must not hold up the others.
        if (!(error instanceof ApiError && error.status === 400)) {
          setup.onUnsaved();
          break;
        }
      }
      const { id } = record;
      if (!write(unsentKey(), readUnsent().filter((other) => other.id !== id))) break;
    }
  } finally {
    sending = false;
  }
  if (saved) setup.onSaved();
}

function keep(record: SessionRecord | null) {
  if (!record) return;
  if (write(unsentKey(), [...readUnsent(), record])) void sendWaiting();
  else void send(record).then(setup!.onSaved, setup!.onUnsaved);
}

function apply({ timer, record }: Step) {
  save(timer);
  keep(record);
}

const begin = () => save(rules.start(state!.timer, Date.now(), crypto.randomUUID()));

function finish(now: number) {
  const { settings, onEnd } = setup!;
  const { timer } = state!;
  const step = rules.complete(timer, settings, now);
  apply(step);
  if (now - timer.endsAt! > AWAY) return;
  if (settings.sound) playChime();
  onEnd(timer.mode, step.timer.mode);
  if (settings.autoStart) begin();
}

export function tick() {
  if (!state || !setup || state.timer.status !== 'running') return;
  const now = Date.now();
  if (rules.isDue(state.timer, now)) {
    // Another tab may have ended this session already.
    const saved = read(timerKey());
    if (rules.isTimer(saved) && saved.sessionId !== state.timer.sessionId) show(saved, now);
    else finish(now);
    return;
  }
  const shown = rules.clock(rules.remainingAt(state.timer, state.now));
  if (rules.clock(rules.remainingAt(state.timer, now)) !== shown) show(state.timer, now);
}

/** Reads the saved timer: at the start, and when another tab changed it. */
export function loadTimer() {
  if (!setup) return;
  const saved = read(timerKey());
  show(rules.applyLengths(rules.isTimer(saved) ? saved : (state?.timer ?? rules.newTimer(setup.settings)), setup.settings));
  tick();
}

export function setUpFocus(next: Setup) {
  const isNew = setup?.userId !== next.userId;
  setup = next;
  if (isNew) state = null;
  if (!state) {
    loadTimer();
    void sendWaiting();
  } else {
    const timer = rules.applyLengths(state.timer, next.settings);
    if (timer !== state.timer) save(timer);
  }
}

export const isTimerKey = (key: string | null) => Boolean(setup) && key === timerKey();

/** What the buttons do. The timer is there before any of them can be pressed. */
export const focusTimer = {
  start: () => {
    unlockChime();
    begin();
  },
  pause: () => save(rules.pause(state!.timer, Date.now())),
  skip: () => apply(rules.skip(state!.timer, setup!.settings, Date.now())),
  reset: () => apply(rules.reset(state!.timer, setup!.settings, Date.now())),
  chooseMode: (mode: Mode) => save(rules.chooseMode(state!.timer, mode, setup!.settings)),
  chooseTask: (task: FocusTask | null) => save({ ...state!.timer, task }),
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** The timer and the time it was last looked at. Null until it is read from this browser. */
export const useFocusTimer = () => useSyncExternalStore(subscribe, () => state, () => null);
