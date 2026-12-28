import { z } from 'zod';
import { PRIORITIES, STATUSES } from './lib/constants.js';
import { isIsoDate, isTime, isTimeZone } from './lib/dates.js';

const text = (max: number) => z.string().trim().max(max, `Use ${max} characters or fewer.`);
const required = (max: number, message: string) => text(max).min(1, message);

const isoDate = z.string().refine(isIsoDate, 'Enter a date as YYYY-MM-DD.');
const moment = z.iso.datetime({ offset: true, error: 'Enter a date and time.' }).transform((value) => new Date(value));

const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email('Enter an email address like name@example.com.'));
const newPassword = z
  .string()
  .min(10, 'Use at least 10 characters.')
  .max(200, 'Use 200 characters or fewer.');
const timeZone = z.string().refine(isTimeZone, 'Choose a time zone from the list.');

export const signupBody = z.object({
  name: required(80, 'Enter your name.'),
  email,
  password: newPassword,
  timeZone: timeZone.default('UTC'),
});
export const loginBody = z.object({ email, password: z.string().min(1, 'Enter your password.').max(200) });
/** Spaces are fine, because some apps copy the code with one in the middle. */
export const verifyEmailBody = z.object({
  code: z.string().max(20).transform((value) => value.replace(/\s/g, '')).pipe(z.string().regex(/^\d{6}$/, 'Enter the 6 digits from the email.')),
});
export const googleStartQuery = z.object({ timeZone: timeZone.catch('UTC') });
export const forgotPasswordBody = z.object({ email });
export const resetPasswordBody = z.object({ token: z.string().min(1).max(200), password: newPassword });

/** The longest a focus session or break can be. */
const MAX_MINUTES = 180;
const minutes = z.number({ error: 'Enter a number of minutes.' }).int('Use whole minutes.').min(1, 'Use at least 1 minute.').max(MAX_MINUTES, `Use ${MAX_MINUTES} minutes or fewer.`);

export const updateMeBody = z
  .object({
    name: required(80, 'Enter your name.'),
    timeZone,
    prefs: z
      .object({
        emailReminders: z.boolean(),
        inAppReminders: z.boolean(),
        deadlineLeadDays: z.number().int().min(0).max(14),
        startLeadMinutes: z.number().int().min(0).max(1440),
        waitingDays: z.number().int().min(1).max(60),
      })
      .partial(),
    timer: z.object({ focus: minutes, short: minutes, long: minutes, sound: z.boolean(), autoStart: z.boolean() }).partial(),
  })
  .partial();
/** The password, or the account's email for people who only log in with Google. */
export const deleteMeBody = z.object({ password: z.string().max(200).default(''), email: z.string().trim().toLowerCase().max(254).default('') });

const tags = z
  .array(text(30).transform((tag) => tag.toLowerCase()))
  .max(20, 'Use 20 tags or fewer.')
  .transform((list) => [...new Set(list.filter(Boolean))]);
const time = z.union([z.literal(''), z.string().refine(isTime, 'Enter a time as HH:MM.')]);

const taskFields = z.object({
  title: required(200, 'Say what needs doing.'),
  notes: text(20_000),
  priority: z.enum(PRIORITIES),
  day: isoDate.nullable(),
  time,
  due: isoDate.nullable(),
  place: text(120),
  tags,
});
export const createTaskBody = taskFields
  .partial()
  .required({ title: true })
  .extend({ status: z.enum(STATUSES).default('todo'), allowDuplicate: z.boolean().default(false) });
export const updateTaskBody = taskFields.partial().extend({ archived: z.boolean().optional() });

const objectId = z.string().regex(/^[0-9a-f]{24}$/i, 'Not a valid id.');
export const moveBody = z.object({
  status: z.enum(STATUSES),
  beforeId: objectId.nullable().default(null),
});

const oneOrMany = <T extends z.ZodType>(item: T) =>
  z.preprocess((value) => (value === undefined || Array.isArray(value) ? value : [value]), z.array(item).optional());
export const listQuery = z.object({
  q: z.string().trim().max(120).optional(),
  status: oneOrMany(z.enum(STATUSES)),
  tag: oneOrMany(z.string().trim().toLowerCase().max(30)),
  priority: oneOrMany(z.enum(PRIORITIES)),
  dayFrom: isoDate.optional(),
  dayTo: isoDate.optional(),
  noDay: z.enum(['true']).optional(),
  dueFrom: isoDate.optional(),
  dueTo: isoDate.optional(),
  noDue: z.enum(['true']).optional(),
  archived: z.enum(['true', 'false', 'all']).default('false'),
});

const personFields = z.object({
  name: required(120, "Enter the person's name."),
  email: z.union([z.literal(''), email]),
  phone: text(40),
  notes: text(2000),
});
export const createPersonBody = personFields.partial().required({ name: true });
export const updatePersonBody = personFields.partial();

export const createReminderBody = z.object({
  title: required(200, 'Say what to remind you about.'),
  dueAt: moment,
  taskId: objectId.nullable().default(null),
});
export const updateReminderBody = z
  .object({ status: z.literal('done') })
  .or(z.object({ snoozeUntil: moment.refine((date) => date > new Date(), 'Pick a time in the future.') }));
export const remindersQuery = z.object({ taskId: objectId.optional() });

/** A little ahead is fine, because the clock of a device can be off. */
const CLOCK_SLACK = 3_600_000;
export const createFocusSessionBody = z.object({
  id: z.uuid('Not a valid id.'),
  taskId: objectId.nullable().default(null),
  startedAt: moment.refine((date) => date.getTime() < Date.now() + CLOCK_SLACK, 'A session cannot start in the future.'),
  seconds: z.number().int().min(1).max(MAX_MINUTES * 60),
  completed: z.boolean(),
});

export const importBody = z.object({ csv: z.string().min(1, 'Choose a CSV file.').max(1_000_000), dryRun: z.boolean().default(false) });
