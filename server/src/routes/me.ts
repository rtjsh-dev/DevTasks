import { Router } from 'express';
import { verifyPassword } from '../lib/crypto.js';
import { HttpError } from '../lib/errors.js';
import { check } from '../middleware/http.js';
import { publicUser, User, type UserDoc } from '../models/user.js';
import { deleteMeBody, updateMeBody } from '../schemas.js';
import { clearSessionCookie, deleteAccount } from '../services/accounts.js';
import { syncAllReminders } from '../services/reminders.js';

export const meRoutes = Router();

const profile = async (user: UserDoc) => ({
  user: publicUser(user),
  hasPassword: Boolean(await User.exists({ _id: user._id, passwordHash: { $ne: null } })),
});

meRoutes.get('/', async (req, res) => {
  res.json(await profile(req.user));
});

meRoutes.patch('/', async (req, res) => {
  const { prefs, timer, ...fields } = check(updateMeBody, req.body);
  const { user } = req;
  user.set(fields);
  for (const [name, value] of Object.entries(prefs ?? {})) user.set(`prefs.${name}`, value);
  for (const [name, value] of Object.entries(timer ?? {})) user.set(`timer.${name}`, value);
  const affectsReminders = user.isModified('timeZone') || user.isModified('prefs');
  await user.save();
  if (affectsReminders) await syncAllReminders(user);
  res.json(await profile(user));
});

meRoutes.delete('/', async (req, res) => {
  const { password, email } = check(deleteMeBody, req.body);
  const stored = await User.findById(req.user._id).select('passwordHash');
  if (!stored?.passwordHash) {
    if (email !== req.user.email) {
      throw new HttpError(400, 'wrong_email', 'Check the highlighted fields.', {
        fields: { email: 'That is not the email of this account.' },
      });
    }
  } else if (!(await verifyPassword(password, stored.passwordHash))) {
    throw new HttpError(400, 'wrong_password', 'Check the highlighted fields.', {
      fields: { password: 'That password is not right.' },
    });
  }
  await deleteAccount(req.user._id);
  clearSessionCookie(res);
  res.status(204).end();
});
