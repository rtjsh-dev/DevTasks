import { randomInt } from 'node:crypto';
import { config } from '../config.js';
import { hashToken } from '../lib/crypto.js';
import { HttpError } from '../lib/errors.js';
import { User, type UserDoc } from '../models/user.js';
import { sendMail } from './mail.js';

const MINUTE = 60_000;
const CODE_LENGTH = 15 * MINUTE;
const RESEND_PAUSE = MINUTE;
/** Six digits are easy to guess with unlimited tries, so each code allows only a few. */
const MAX_TRIES = 5;

const hashCode = (user: UserDoc, code: string) => hashToken(`${user.id}:${code}`);

/** Emails a new code, which replaces the one before. */
export async function sendCode(user: UserDoc) {
  const now = Date.now();
  const code = String(randomInt(1_000_000)).padStart(6, '0');
  // Checked and saved in one step, so two clicks at once send one email.
  const saved = await User.updateOne(
    {
      _id: user._id,
      emailVerified: false,
      $or: [{ 'emailCode.sentAt': null }, { 'emailCode.sentAt': { $lte: new Date(now - RESEND_PAUSE) } }],
    },
    { emailCode: { hash: hashCode(user, code), sentAt: new Date(now), expiresAt: new Date(now + CODE_LENGTH), tries: 0 } },
  );
  if (!saved.matchedCount) {
    throw new HttpError(429, 'code_just_sent', 'A code was sent less than a minute ago. Check your inbox and spam folder, or wait a moment.');
  }
  try {
    await sendMail({
      to: user.email,
      subject: `${code} is your DevTasks code`,
      lines: [`Hi ${user.name},`, 'Enter this code in DevTasks to confirm your email. It works for 15 minutes.'],
      code,
      action: { label: 'Enter the code', url: `${config.WEB_URL}/verify-email` },
      footer: 'If you did not create an account, ignore this email. Nobody can use the account without the code.',
    });
  } catch (error) {
    console.error('Verification email failed:', error);
    // Nothing arrived, so there is no reason to wait before trying again.
    await User.updateOne({ _id: user._id }, { $unset: { emailCode: 1 } });
    throw new HttpError(502, 'email_failed', 'The email could not be sent. Try again in a few minutes.');
  }
}

export async function verifyCode(user: UserDoc, code: string) {
  // The try is counted before the code is compared, so guesses sent at the same time all count.
  const current = await User.findOneAndUpdate(
    { _id: user._id, emailVerified: false, 'emailCode.expiresAt': { $gt: new Date() }, 'emailCode.tries': { $lt: MAX_TRIES } },
    { $inc: { 'emailCode.tries': 1 } },
    { returnDocument: 'after' },
  );
  if (!current) throw new HttpError(400, 'code_expired', 'This code no longer works. Send a new one.');
  if (current.emailCode?.hash !== hashCode(user, code)) {
    throw new HttpError(400, 'wrong_code', 'Check the highlighted fields.', {
      fields: { code: 'That code is not right. Use the one from the newest email.' },
    });
  }
  const verified = await User.findOneAndUpdate(
    { _id: user._id },
    { $set: { emailVerified: true }, $unset: { emailCode: 1 } },
    { returnDocument: 'after' },
  );
  return verified!;
}
