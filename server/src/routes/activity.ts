import { Router } from 'express';
import { notFound } from '../lib/errors.js';
import { check, idParam } from '../middleware/http.js';
import { Notification, publicNotification } from '../models/notification.js';
import { publicReminder, Reminder } from '../models/reminder.js';
import { Task } from '../models/task.js';
import { createReminderBody, remindersQuery, updateReminderBody } from '../schemas.js';
import { computeAnalytics } from '../services/analytics.js';
import { findOwned } from '../services/tasks.js';

export const reminderRoutes = Router();

reminderRoutes.get('/', async (req, res) => {
  const { taskId } = check(remindersQuery, req.query);
  const owned = { userId: req.user._id, ...(taskId && { taskId }) };
  const [open, done] = await Promise.all([
    Reminder.find({ ...owned, status: { $ne: 'done' } }).sort({ dueAt: 1 }),
    Reminder.find({ ...owned, status: 'done' }).sort({ updatedAt: -1 }).limit(20),
  ]);
  res.json({ reminders: [...open, ...done].map(publicReminder) });
});

reminderRoutes.post('/', async (req, res) => {
  const body = check(createReminderBody, req.body);
  if (body.taskId) await findOwned(req.user._id, body.taskId);
  const reminder = await Reminder.create({ ...body, userId: req.user._id, type: 'custom' });
  res.status(201).json({ reminder: publicReminder(reminder) });
});

reminderRoutes.patch('/:id', async (req, res) => {
  const body = check(updateReminderBody, req.body);
  const filter = { _id: idParam(req.params.id, 'Reminder'), userId: req.user._id };
  const change = 'snoozeUntil' in body ? { status: 'scheduled' as const, dueAt: body.snoozeUntil } : body;
  const reminder = await Reminder.findOneAndUpdate(filter, change, { returnDocument: 'after' });
  if (!reminder) throw notFound('Reminder');
  // The reminder is dealt with, so its notification no longer needs attention.
  await Notification.updateMany({ userId: req.user._id, reminderId: reminder._id, readAt: null }, { readAt: new Date() });
  res.json({ reminder: publicReminder(reminder) });
});

reminderRoutes.delete('/:id', async (req, res) => {
  const { deletedCount } = await Reminder.deleteOne({ _id: idParam(req.params.id, 'Reminder'), userId: req.user._id });
  if (!deletedCount) throw notFound('Reminder');
  res.status(204).end();
});

export const notificationRoutes = Router();

notificationRoutes.get('/', async (req, res) => {
  const userId = req.user._id;
  const [notifications, unread] = await Promise.all([
    Notification.find({ userId }).sort({ createdAt: -1 }).limit(30),
    Notification.countDocuments({ userId, readAt: null }),
  ]);
  res.json({ notifications: notifications.map(publicNotification), unread });
});

notificationRoutes.post('/read-all', async (req, res) => {
  await Notification.updateMany({ userId: req.user._id, readAt: null }, { readAt: new Date() });
  res.status(204).end();
});

notificationRoutes.patch('/:id/read', async (req, res) => {
  const filter = { _id: idParam(req.params.id, 'Notification'), userId: req.user._id };
  const notification = await Notification.findOneAndUpdate(filter, { readAt: new Date() }, { returnDocument: 'after' });
  if (!notification) throw notFound('Notification');
  res.json({ notification: publicNotification(notification) });
});

export const analyticsRoutes = Router();

analyticsRoutes.get('/', async (req, res) => {
  const tasks = await Task.find({ userId: req.user._id }).select('tags status archivedAt statusHistory');
  res.json(computeAnalytics(tasks, req.user.timeZone));
});
