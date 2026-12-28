import type { TimerSettings } from './focus';
import type { Status } from './status';

export type Priority = 'low' | 'medium' | 'high';

export interface User {
  id: string;
  name: string;
  email: string;
  /** Until this is true, the server only answers about the account itself. */
  emailVerified: boolean;
  timeZone: string;
  prefs: {
    emailReminders: boolean;
    inAppReminders: boolean;
    deadlineLeadDays: number;
    startLeadMinutes: number;
    waitingDays: number;
  };
  timer: TimerSettings;
}

export interface Me {
  user: User;
  /** False for people who only log in with Google. */
  hasPassword: boolean;
}

export interface TaskFields {
  title: string;
  priority: Priority;
  /** The day it is planned for, YYYY-MM-DD. */
  day: string | null;
  /** When it starts on that day, HH:MM, or empty. */
  time: string;
  /** The last day it can be done, YYYY-MM-DD. */
  due: string | null;
  place: string;
  tags: string[];
}

export interface Task extends TaskFields {
  id: string;
  status: Status;
  position: number;
  statusChangedAt: string;
  archivedAt: string | null;
  createdAt: string;
}

export interface Person {
  id: string;
  name: string;
  email: string;
  phone: string;
  notes: string;
}

export interface TaskDetail extends Task {
  notes: string;
  people: Person[];
  /** Days it was planned for and moved from before it was done. */
  missedDays: string[];
  statusHistory: { from: Status | null; to: Status; at: string }[];
}

export interface Reminder {
  id: string;
  taskId: string | null;
  type: 'deadline' | 'start' | 'waiting' | 'custom';
  title: string;
  dueAt: string;
  eventAt: string | null;
  status: 'scheduled' | 'due' | 'done';
}

export interface Notification {
  id: string;
  taskId: string | null;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

export interface Analytics {
  totals: { tracked: number; open: number; done: number };
  perWeek: { weekStart: string; count: number }[];
  statusTimes: { status: Status; averageDays: number | null; moves: number }[];
  tags: { tag: string; total: number; done: number; doneRate: number }[];
}

export interface FocusDay {
  /** YYYY-MM-DD */
  day: string;
  seconds: number;
  completed: number;
}

export interface FocusOverview {
  today: FocusDay;
  /** The last seven days, today last. */
  week: FocusDay[];
  /** Days in a row with a finished session. */
  streak: number;
  recent: { id: string; taskId: string | null; title: string; startedAt: string; seconds: number; completed: boolean }[];
}

export interface ImportResult {
  ready: number;
  duplicates: number;
  imported: number;
  errors: { row: number; message: string }[];
}
