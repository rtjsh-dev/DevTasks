import type { RequestHandler } from 'express';
import { hashToken } from '../lib/crypto.js';
import { HttpError } from '../lib/errors.js';
import { User, type UserDoc } from '../models/user.js';
import { SESSION_COOKIE } from '../services/accounts.js';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user: UserDoc;
    }
  }
}

export const requireUser: RequestHandler = async (req, _res, next) => {
  const token: unknown = req.cookies?.[SESSION_COOKIE];
  const now = new Date();
  const user =
    typeof token === 'string' && token
      ? await User.findOne({
          sessions: { $elemMatch: { tokenHash: hashToken(token), expiresAt: { $gt: now } } },
        }).select('-passwordHash -sessions -passwordReset -emailCode')
      : null;
  if (!user) throw new HttpError(401, 'not_logged_in', 'Log in to continue.');
  req.user = user;
  next();
};

/** For everything except the account itself: the email must be confirmed first. */
export const requireVerified: RequestHandler[] = [
  requireUser,
  (req, _res, next) => {
    if (req.user.emailVerified === false) throw new HttpError(403, 'email_not_verified', 'Confirm your email to continue.');
    next();
  },
];
