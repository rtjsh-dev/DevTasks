import { useSyncExternalStore } from 'react';
import { isStatus, type Status } from './status';

/** A task someone added on the start page before having an account. */
export interface KeptTask {
  id: string;
  title: string;
  status: Status;
  position: number;
  day: string | null;
  /** HH:MM, or empty. */
  time: string;
  due: string | null;
}

export const MAX_KEPT = 10;
const KEY = 'kept-tasks';
const NONE: KeptTask[] = [];
const listeners = new Set<() => void>();
let current: KeptTask[] | undefined;

export function parseKept(text: string | null): KeptTask[] {
  try {
    const list: unknown = JSON.parse(text ?? '[]');
    if (!Array.isArray(list)) return NONE;
    return list.filter((task) => task && typeof task.id === 'string' && task.title && isStatus(task.status) && Number.isFinite(task.position)).slice(0, MAX_KEPT);
  } catch {
    return NONE;
  }
}

function read() {
  if (!current) {
    try {
      current = parseKept(sessionStorage.getItem(KEY));
    } catch {
      current = NONE;
    }
  }
  return current;
}

/** Only for this tab, so the next person at a shared computer does not get them. Signing up or in happens in the same tab. */
export function keepTasks(tasks: KeptTask[]) {
  current = tasks;
  try {
    if (tasks.length) sessionStorage.setItem(KEY, JSON.stringify(tasks));
    else sessionStorage.removeItem(KEY);
  } catch {
    // Storage is blocked or full. The start page still works, but the tasks are lost on the next page.
  }
  listeners.forEach((listener) => listener());
}

/** Hands them over once, so they cannot be added to an account twice. */
export function takeKeptTasks() {
  const tasks = read();
  if (tasks.length) keepTasks(NONE);
  return tasks;
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useKeptTasks = () => useSyncExternalStore(subscribe, read, () => NONE);
