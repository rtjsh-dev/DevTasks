import { model, Schema, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { PRIORITIES, STATUSES } from '../lib/constants.js';
import { titleKey } from '../lib/normalize.js';

const personSchema = new Schema({
  name: { type: String, required: true },
  email: { type: String, default: '' },
  phone: { type: String, default: '' },
  notes: { type: String, default: '' },
});

const taskSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true },
    notes: { type: String, default: '' },
    status: { type: String, enum: STATUSES, required: true, default: 'todo' },
    priority: { type: String, enum: PRIORITIES, required: true, default: 'medium' },
    /** The day it is planned for, as YYYY-MM-DD. A date and not a moment, so it reads the same in every time zone. */
    day: { type: String, default: null },
    /** The start time on that day, as HH:MM, or empty. */
    time: { type: String, default: '' },
    /** The last day it can be done, as YYYY-MM-DD. */
    due: { type: String, default: null },
    place: { type: String, default: '' },
    tags: { type: [String], default: [] },
    people: [personSchema],
    /** Days it was planned for and moved from before it was done. Progress counts those days as missed. */
    missedDays: { type: [String], default: [] },
    /** Order within the column, lowest first. Gaps let a card move without touching its neighbours. */
    position: { type: Number, required: true, default: 0 },
    statusChangedAt: { type: Date, required: true, default: Date.now },
    statusHistory: [
      {
        _id: false,
        from: { type: String, enum: [...STATUSES, null], default: null },
        to: { type: String, enum: STATUSES, required: true },
        at: { type: Date, required: true },
      },
    ],
    archivedAt: { type: Date, default: null },
    titleKey: { type: String, default: '' },
  },
  { timestamps: true },
);

taskSchema.index({ userId: 1, archivedAt: 1, status: 1, position: 1 });
taskSchema.index({ userId: 1, titleKey: 1, day: 1 });

taskSchema.pre('validate', function () {
  if (this.time && !this.day) this.invalidate('time', 'Pick a day for this time.');
  this.titleKey = titleKey(this.title);
});

export const Task = model('Task', taskSchema);
export type TaskFields = InferSchemaType<typeof taskSchema>;
export type TaskDoc = HydratedDocument<TaskFields>;

/** Everything a card, table row or calendar entry needs, without notes and people. */
export const summary = (task: TaskDoc) => ({
  id: task.id as string,
  title: task.title,
  status: task.status,
  priority: task.priority,
  day: task.day,
  time: task.time,
  due: task.due,
  place: task.place,
  tags: task.tags,
  position: task.position,
  statusChangedAt: task.statusChangedAt,
  archivedAt: task.archivedAt,
  createdAt: task.createdAt,
});

export const detail = (task: TaskDoc) => ({
  ...summary(task),
  notes: task.notes,
  people: task.people.map(({ _id, name, email, phone, notes }) => ({ id: String(_id), name, email, phone, notes })),
  missedDays: task.missedDays,
  statusHistory: task.statusHistory.map(({ from, to, at }) => ({ from, to, at })),
});
