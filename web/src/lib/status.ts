import type { Priority } from './types';

export const STATUSES = ['todo', 'doing', 'waiting', 'done', 'dropped'] as const;
export type Status = (typeof STATUSES)[number];

/** Nothing more to do, whichever way it went. */
export const CLOSED = ['done', 'dropped'] as const satisfies Status[];
export const isClosed = (status: Status) => (CLOSED as readonly Status[]).includes(status);

export const isStatus = (value: unknown): value is Status => STATUSES.includes(value as Status);

export const STATUS_LABELS: Record<Status, string> = {
  todo: 'To do',
  doing: 'Doing',
  waiting: 'Waiting',
  done: 'Done',
  dropped: 'Dropped',
};

/** Full class names, so Tailwind can find them. */
export const STATUS_BG: Record<Status, string> = {
  todo: 'bg-todo',
  doing: 'bg-doing',
  waiting: 'bg-waiting',
  done: 'bg-done',
  dropped: 'bg-dropped',
};

export const PRIORITY_LABELS: Record<Priority, string> = { high: 'High', medium: 'Medium', low: 'Low' };

/** How long finished and dropped tasks stay on the board and in the 3D view, so they do not pile up. */
export const KEPT_ON_BOARD_DAYS = 7;
export const onBoard = ({ status, statusChangedAt }: { status: Status; statusChangedAt?: string }, now = Date.now()) =>
  !isClosed(status) || !statusChangedAt || now - Date.parse(statusChangedAt) < KEPT_ON_BOARD_DAYS * 86_400_000;
