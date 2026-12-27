import { model, Schema, type HydratedDocument, type InferSchemaType } from 'mongoose';

export const REMINDER_TYPES = ['deadline', 'start', 'waiting', 'custom'] as const;

const reminderSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    taskId: { type: Schema.Types.ObjectId, ref: 'Task', default: null },
    type: { type: String, enum: REMINDER_TYPES, required: true },
    title: { type: String, required: true },
    /** When to notify. Snoozing moves this. */
    dueAt: { type: Date, required: true },
    /** What the reminder is about: a due date or a start time. */
    eventAt: { type: Date, default: null },
    status: { type: String, enum: ['scheduled', 'due', 'done'], required: true, default: 'scheduled' },
    /** Set for reminders DevTasks makes itself, e.g. "deadline:<task id>". */
    key: { type: String },
    /** The time first worked out for an automatic reminder. If it changes, the reminder starts over. */
    autoDueAt: { type: Date, default: null },
    email: { type: String, enum: ['none', 'pending', 'sending', 'sent', 'failed'], default: 'none' },
    emailAttempts: { type: Number, default: 0 },
  },
  { timestamps: true },
);

reminderSchema.index({ userId: 1, status: 1, dueAt: 1 });
reminderSchema.index({ status: 1, dueAt: 1 });
reminderSchema.index({ email: 1 });
reminderSchema.index({ taskId: 1 });
reminderSchema.index({ userId: 1, key: 1 }, { unique: true, partialFilterExpression: { key: { $type: 'string' } } });

// Its own collection, so reminders from the job tracker this grew from are never sent.
export const Reminder = model('Reminder', reminderSchema, 'taskreminders');
export type ReminderDoc = HydratedDocument<InferSchemaType<typeof reminderSchema>>;

export const publicReminder = (reminder: ReminderDoc) => ({
  id: reminder.id as string,
  taskId: reminder.taskId ? String(reminder.taskId) : null,
  type: reminder.type,
  title: reminder.title,
  dueAt: reminder.dueAt,
  eventAt: reminder.eventAt,
  status: reminder.status,
});
