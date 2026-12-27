import { isClosed, STATUS_LABELS } from '../lib/constants.js';
import { config } from '../config.js';
import { atHour, atTime, formatDate, formatMoment, todayIn } from '../lib/dates.js';
import { Notification } from '../models/notification.js';
import { Reminder, type ReminderDoc } from '../models/reminder.js';
import { Task, type TaskDoc } from '../models/task.js';
import { User, type UserDoc } from '../models/user.js';
import { sendMail } from './mail.js';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const MORNING = 9;
const MAX_EMAIL_ATTEMPTS = 3;
/** Nudges older than this are not suggested, so importing an old list does not flood the user. */
const STALE_WAITING = 14 * DAY;

interface Planned {
  key: string;
  type: ReminderDoc['type'];
  title: string;
  dueAt: Date;
  eventAt: Date | null;
  /** The event has passed: keep a reminder that already exists, but do not start a new one. */
  past: boolean;
}

type Planner = Pick<UserDoc, 'timeZone' | 'prefs'>;

/** Works out which automatic reminders a task should have. */
export function planReminders(task: TaskDoc, user: Planner, now = new Date()): Planned[] {
  if (task.archivedAt || isClosed(task.status)) return [];
  const prefs = user.prefs!;
  const plans: Planned[] = [];

  if (task.due) {
    plans.push({
      key: `deadline:${task.id}`,
      type: 'deadline',
      title: `Due: ${task.title}`,
      dueAt: atHour(task.due, MORNING, user.timeZone, -prefs.deadlineLeadDays),
      eventAt: atHour(task.due, 0, user.timeZone),
      past: task.due < todayIn(user.timeZone, now),
    });
  }

  if (task.day && task.time) {
    const start = atTime(task.day, task.time, user.timeZone);
    plans.push({
      key: `start:${task.id}`,
      type: 'start',
      title: `${task.time} ${task.title}`,
      dueAt: new Date(start.getTime() - prefs.startLeadMinutes * MINUTE),
      eventAt: start,
      past: start <= now,
    });
  }

  if (task.status === 'waiting') {
    const changedOn = todayIn(user.timeZone, task.statusChangedAt);
    const dueAt = atHour(changedOn, MORNING, user.timeZone, prefs.waitingDays);
    plans.push({
      key: `waiting:${task.id}`,
      type: 'waiting',
      title: `Still waiting: ${task.title}`,
      dueAt,
      eventAt: null,
      past: now.getTime() - dueAt.getTime() > STALE_WAITING,
    });
  }
  return plans;
}

/** Brings the stored reminders in line with the application. Snoozed and finished ones are left alone. */
export async function syncReminders(task: TaskDoc, user: UserDoc, now = new Date()) {
  const plans = planReminders(task, user, now);
  const existing = await Reminder.find({ userId: task.userId, taskId: task._id, key: { $type: 'string' } });
  const byKey = new Map(existing.map((reminder) => [reminder.key!, reminder]));

  for (const plan of plans) {
    const { past, key, ...fields } = plan;
    const current = byKey.get(key);
    const unchanged = current?.autoDueAt?.getTime() === plan.dueAt.getTime();
    if (current && unchanged) {
      byKey.delete(key);
      if (current.title !== plan.title) await Reminder.updateOne({ _id: current._id }, { title: plan.title });
    } else if (!past) {
      byKey.delete(key);
      await Reminder.updateOne(
        { userId: task.userId, key },
        {
          $set: { ...fields, taskId: task._id, autoDueAt: plan.dueAt, status: 'scheduled', email: 'none', emailAttempts: 0 },
        },
        { upsert: true },
      );
    }
  }

  const outdated = [...byKey.values()].filter((reminder) => reminder.status !== 'done');
  if (outdated.length) await Reminder.deleteMany({ _id: { $in: outdated.map((reminder) => reminder._id) } });
}

export async function syncAllReminders(user: UserDoc) {
  const tasks = await Task.find({ userId: user._id, archivedAt: null });
  for (const task of tasks) await syncReminders(task, user);
}

function describe(reminder: ReminderDoc, task: TaskDoc | null, user: UserDoc): string {
  if (reminder.type === 'deadline' && task?.due) return `It is due on ${formatDate(task.due)}.`;
  if (reminder.type === 'start' && reminder.eventAt) {
    return `It starts on ${formatMoment(reminder.eventAt, user.timeZone)} (${user.timeZone}).`;
  }
  if (reminder.type === 'waiting' && task) {
    return `This has been in ${STATUS_LABELS[task.status]} since ${formatDate(todayIn(user.timeZone, task.statusChangedAt))}. A short message can move it on.`;
  }
  return '';
}

/**
 * Turns due reminders into notifications and emails. Each reminder is claimed with one atomic update,
 * so running several servers does not send anything twice.
 */
export async function processDueReminders(now = new Date()) {
  let notified = 0;
  for (;;) {
    const reminder = await Reminder.findOneAndUpdate(
      { status: 'scheduled', dueAt: { $lte: now } },
      { status: 'due' },
      { sort: { dueAt: 1 }, returnDocument: 'after' },
    );
    if (!reminder) break;
    const user = await User.findById(reminder.userId);
    if (!user) continue;
    if (user.prefs!.inAppReminders) {
      const task = reminder.taskId ? await Task.findById(reminder.taskId) : null;
      await Notification.create({
        userId: user._id,
        taskId: reminder.taskId,
        reminderId: reminder._id,
        title: reminder.title,
        body: describe(reminder, task, user),
      });
    }
    if (user.prefs!.emailReminders) {
      await Reminder.updateOne({ _id: reminder._id }, { email: 'pending', emailAttempts: 0 });
    }
    notified += 1;
  }
  return { notified, emailed: await sendPendingEmails() };
}

async function sendPendingEmails() {
  let sent = 0;
  const pending = await Reminder.find({ email: 'pending' }).select('_id').limit(200);
  for (const { _id } of pending) {
    const reminder = await Reminder.findOneAndUpdate(
      { _id, email: 'pending' },
      { email: 'sending', $inc: { emailAttempts: 1 } },
      { returnDocument: 'after' },
    );
    const user = reminder && (await User.findById(reminder.userId));
    if (!reminder || !user) continue;
    const task = reminder.taskId ? await Task.findById(reminder.taskId) : null;
    try {
      await sendMail({
        to: user.email,
        subject: reminder.title,
        lines: [`Hi ${user.name},`, `${reminder.title}. ${describe(reminder, task, user)}`.trim()],
        action: task
          ? { label: 'Open the task', url: `${config.WEB_URL}/tasks/${task.id}` }
          : { label: 'Open your reminders', url: `${config.WEB_URL}/reminders` },
        footer: `You can turn reminder emails off in Settings: ${config.WEB_URL}/settings`,
      });
      await Reminder.updateOne({ _id }, { email: 'sent' });
      sent += 1;
    } catch (error) {
      console.error(`Reminder email failed (attempt ${reminder.emailAttempts}):`, error);
      await Reminder.updateOne({ _id }, { email: reminder.emailAttempts < MAX_EMAIL_ATTEMPTS ? 'pending' : 'failed' });
    }
  }
  return sent;
}
