import { model, Schema, type HydratedDocument, type InferSchemaType } from 'mongoose';

/** Time spent on a task, or on nothing in particular. Breaks are not kept. */
const focusSessionSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  /** Made by the browser when the timer starts, so sending a session twice saves it once. */
  sessionId: { type: String, required: true },
  taskId: { type: Schema.Types.ObjectId, ref: 'Task', default: null },
  /** The task's title at the time, so the history still reads well after the task is deleted. */
  title: { type: String, default: '' },
  startedAt: { type: Date, required: true },
  /** Without the time it was paused. */
  seconds: { type: Number, required: true },
  /** False when it was stopped early. */
  completed: { type: Boolean, required: true },
});

focusSessionSchema.index({ userId: 1, sessionId: 1 }, { unique: true });
focusSessionSchema.index({ userId: 1, startedAt: -1 });
focusSessionSchema.index({ userId: 1, taskId: 1 });

export const FocusSession = model('FocusSession', focusSessionSchema);
export type FocusSessionDoc = HydratedDocument<InferSchemaType<typeof focusSessionSchema>>;

export const publicFocusSession = (session: FocusSessionDoc) => ({
  id: session.sessionId,
  taskId: session.taskId ? String(session.taskId) : null,
  title: session.title,
  startedAt: session.startedAt,
  seconds: session.seconds,
  completed: session.completed,
});
