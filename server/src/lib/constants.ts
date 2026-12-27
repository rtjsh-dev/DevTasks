export const STATUSES = ['todo', 'doing', 'waiting', 'done', 'dropped'] as const;
export type Status = (typeof STATUSES)[number];

/** Nothing more to do, whichever way it went. */
export const CLOSED = ['done', 'dropped'] as const satisfies Status[];
export const isClosed = (status: Status) => (CLOSED as readonly Status[]).includes(status);

export const STATUS_LABELS: Record<Status, string> = {
  todo: 'To do',
  doing: 'Doing',
  waiting: 'Waiting',
  done: 'Done',
  dropped: 'Dropped',
};

export const PRIORITIES = ['low', 'medium', 'high'] as const;

/** Keeps each account's data small enough to load the board in one request. */
export const MAX_TASKS = 5000;
