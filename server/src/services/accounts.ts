import type { CookieOptions, Response } from 'express';
import mongoose from 'mongoose';
import { config } from '../config.js';
import { hashToken, newToken } from '../lib/crypto.js';
import { FocusSession } from '../models/focus-session.js';
import { Notification } from '../models/notification.js';
import { Reminder } from '../models/reminder.js';
import { Task } from '../models/task.js';
import { User, type UserDoc } from '../models/user.js';

export const SESSION_COOKIE = 'devtasks_session';
const SESSION_LENGTH = 30 * 86_400_000;
const MAX_SESSIONS = 10;

export const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: config.isProduction,
  sameSite: 'lax',
  path: '/',
};

export async function startSession(user: UserDoc, res: Response) {
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_LENGTH);
  await User.updateOne(
    { _id: user._id },
    { $push: { sessions: { $each: [{ tokenHash: hashToken(token), expiresAt }], $slice: -MAX_SESSIONS } } },
  );
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions, expires: expiresAt });
}

export const clearSessionCookie = (res: Response) => res.clearCookie(SESSION_COOKIE, cookieOptions);

export async function endSession(token: string) {
  const tokenHash = hashToken(token);
  await User.updateOne({ 'sessions.tokenHash': tokenHash }, { $pull: { sessions: { tokenHash } } });
}

/** What the job tracker this grew from stored. It is no longer read, but deleting an account still removes it. */
async function deleteTrackHireData(userId: UserDoc['_id']) {
  const { db } = mongoose.connection;
  if (!db) return;
  const conversations = { $or: [{ seekerId: userId }, { employerId: userId }] };
  const candidates = db.collection('candidates');
  const candidateIds = (await candidates.find(conversations).toArray()).map(({ _id }) => _id);
  await Promise.all([
    db.collection('notifications').deleteMany({ $or: [{ userId }, { candidateId: { $in: candidateIds } }] }),
    candidates.deleteMany(conversations),
    db.collection('jobs').deleteMany({ employerId: userId }),
    db.collection('reminders').deleteMany({ userId }),
    db.collection('applications').deleteMany({ userId }),
  ]);
}

/** Deletes the account last, so a failure part-way can be retried by the same person. */
export async function deleteAccount(userId: UserDoc['_id']) {
  await Promise.all([
    Notification.deleteMany({ userId }),
    Reminder.deleteMany({ userId }),
    Task.deleteMany({ userId }),
    FocusSession.deleteMany({ userId }),
    deleteTrackHireData(userId),
  ]);
  await User.deleteOne({ _id: userId });
}
