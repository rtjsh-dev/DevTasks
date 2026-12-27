import { model, Schema, type HydratedDocument, type InferSchemaType } from 'mongoose';

const notificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    taskId: { type: Schema.Types.ObjectId, ref: 'Task', default: null },
    reminderId: { type: Schema.Types.ObjectId, ref: 'Reminder', default: null },
    title: { type: String, required: true },
    body: { type: String, default: '' },
    readAt: { type: Date, default: null },
  },
  { timestamps: true },
);

notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ taskId: 1 });

export const Notification = model('Notification', notificationSchema, 'tasknotifications');
export type NotificationDoc = HydratedDocument<InferSchemaType<typeof notificationSchema>>;

export const publicNotification = (notification: NotificationDoc) => ({
  id: notification.id as string,
  taskId: notification.taskId ? String(notification.taskId) : null,
  title: notification.title,
  body: notification.body,
  readAt: notification.readAt,
  createdAt: notification.createdAt,
});
