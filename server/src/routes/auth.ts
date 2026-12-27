import { Router, type Request, type Response } from 'express';
import { ipKeyGenerator, rateLimit, type Options } from 'express-rate-limit';
import { config } from '../config.js';
import { hashPassword, hashToken, newToken, verifyPassword } from '../lib/crypto.js';
import { HttpError } from '../lib/errors.js';
import { requireUser } from '../middleware/auth.js';
import { check } from '../middleware/http.js';
import { publicUser, User } from '../models/user.js';
import { forgotPasswordBody, googleStartQuery, loginBody, resetPasswordBody, signupBody, verifyEmailBody } from '../schemas.js';
import { clearSessionCookie, cookieOptions, endSession, SESSION_COOKIE, startSession } from '../services/accounts.js';
import { attemptSchema, findOrCreateGoogleUser, GoogleError, googleEnabled, readGoogleAccount, startGoogle, type GoogleProblem } from '../services/google.js';
import { sendMail } from '../services/mail.js';
import { sendCode, verifyCode } from '../services/verification.js';

const MINUTE = 60_000;
const RESET_LENGTH = 60 * MINUTE;
const GOOGLE_COOKIE = 'devtasks_google';
const googleCookieOptions = { ...cookieOptions, path: '/api/auth/google' };

const limiter = (options: Partial<Options>) =>
  rateLimit({
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) =>
      next(new HttpError(429, 'too_many_attempts', 'Too many attempts. Wait 15 minutes and try again.')),
    windowMs: 15 * MINUTE,
    ...options,
  });

/** Compared against when an email is unknown, so both cases take the same time to answer. */
const decoyHash = hashPassword('not a real password');

export function authRoutes() {
  const router = Router();
  const emailOf = (body: unknown) => String((body as { email?: unknown })?.email ?? '').trim().toLowerCase();

  // Guessing one account's password is slowed per address, and trying many accounts is slowed per IP.
  const loginPerAccount = limiter({
    limit: 10,
    skipSuccessfulRequests: true,
    keyGenerator: (req) => `${ipKeyGenerator(req.ip ?? '')}|${emailOf(req.body)}`,
  });
  const loginPerIp = limiter({ limit: 50, skipSuccessfulRequests: true });
  const accountCreation = limiter({ limit: 20 });
  const resets = limiter({ limit: 10 });
  // These are pages the browser opens, so problems are shown on the login page and not as JSON.
  const backToLogin = (res: Response, problem: GoogleProblem) => res.redirect(`${config.WEB_URL}/login?google=${problem}`);
  const google = limiter({ limit: 40, handler: (_req, res) => backToLogin(res, 'busy') });

  router.post('/signup', accountCreation, async (req, res) => {
    const body = check(signupBody, req.body);
    const taken = new HttpError(409, 'email_taken', 'Check the highlighted fields.', {
      fields: { email: 'An account with this email already exists. Log in instead.' },
    });
    if (await User.exists({ email: body.email })) throw taken;
    const { password, ...fields } = body;
    const passwordHash = await hashPassword(password);
    const user = await User.create({ ...fields, passwordHash, emailVerified: false }).catch((error) => {
      throw error?.code === 11000 ? taken : error;
    });
    await startSession(user, res);
    res.status(201).json({ user: publicUser(user) });
    // The account exists either way. If this fails, the next page can send another code.
    sendCode(user).catch((error) => {
      if (!(error instanceof HttpError)) console.error('Verification code failed:', error);
    });
  });

  // Counted per account and not per address, so guessing from many places does not help.
  const perAccount = { keyGenerator: (req: Request) => req.user.id as string };
  const codeTries = limiter({ limit: 20, ...perAccount });
  const codeEmails = limiter({ limit: 5, ...perAccount });

  router.post('/verify-email', requireUser, codeTries, async (req, res) => {
    const { code } = check(verifyEmailBody, req.body);
    const user = req.user.emailVerified === false ? await verifyCode(req.user, code) : req.user;
    res.json({ user: publicUser(user) });
  });

  router.post('/verify-email/resend', requireUser, codeEmails, async (req, res) => {
    if (req.user.emailVerified === false) await sendCode(req.user);
    res.status(202).json({ message: `A new code is on its way to ${req.user.email}.` });
  });

  router.post('/login', loginPerIp, loginPerAccount, async (req, res) => {
    const { email, password } = check(loginBody, req.body);
    const user = await User.findOne({ email });
    const matches = await verifyPassword(password, user?.passwordHash ?? (await decoyHash));
    if (!user?.passwordHash || !matches) {
      throw new HttpError(401, 'wrong_login', 'The email or password is not right.');
    }
    await startSession(user, res);
    res.json({ user: publicUser(user) });
  });

  router.get('/methods', (_req, res) => {
    res.json({ google: googleEnabled() });
  });

  router.get('/google', google, (req, res) => {
    if (!googleEnabled()) return backToLogin(res, 'failed');
    const { attempt, url } = startGoogle(check(googleStartQuery, req.query));
    res.cookie(GOOGLE_COOKIE, attempt, { ...googleCookieOptions, maxAge: 10 * MINUTE });
    res.redirect(url);
  });

  router.get('/google/callback', google, async (req, res) => {
    const { data: attempt } = attemptSchema.safeParse(req.cookies?.[GOOGLE_COOKIE]);
    res.clearCookie(GOOGLE_COOKIE, googleCookieOptions);
    try {
      const { code, state, error } = req.query;
      if (!googleEnabled() || !attempt || state !== attempt.state) throw new GoogleError('failed', 'The sign-in was not started in this browser, or took too long');
      if (error === 'access_denied') throw new GoogleError('cancelled');
      if (typeof code !== 'string') throw new GoogleError('failed', `Google sent no code: ${String(error)}`);
      const user = await findOrCreateGoogleUser(await readGoogleAccount(code, attempt), attempt);
      await startSession(user, res);
      res.redirect(`${config.WEB_URL}/board`);
    } catch (error) {
      const problem = error instanceof GoogleError ? error.problem : 'failed';
      if (problem === 'failed') console.error('Google sign-in failed:', error instanceof Error ? error.message : error);
      backToLogin(res, problem);
    }
  });

  router.post('/logout', async (req, res) => {
    const token: unknown = req.cookies?.[SESSION_COOKIE];
    if (typeof token === 'string') await endSession(token);
    clearSessionCookie(res);
    res.status(204).end();
  });

  router.post('/forgot-password', resets, async (req, res) => {
    const { email } = check(forgotPasswordBody, req.body);
    // The answer is sent first and never changes, so nobody can learn which emails have accounts.
    res.status(202).json({ message: 'If that email has an account, a reset link is on its way.' });
    try {
      const token = newToken();
      const user = await User.findOneAndUpdate(
        { email },
        { passwordReset: { tokenHash: hashToken(token), expiresAt: new Date(Date.now() + RESET_LENGTH) } },
      );
      if (!user) return;
      await sendMail({
        to: user.email,
        subject: 'Reset your DevTasks password',
        lines: [`Hi ${user.name},`, 'Use this link to choose a new password. It works once, for the next hour.'],
        action: { label: 'Choose a new password', url: `${config.WEB_URL}/reset-password?token=${token}` },
        footer: 'If you did not ask for this, ignore this email. Your password stays the same.',
      });
    } catch (error) {
      console.error('Password reset email failed:', error);
    }
  });

  router.post('/reset-password', resets, async (req, res) => {
    const { token, password } = check(resetPasswordBody, req.body);
    const passwordHash = await hashPassword(password);
    // Changing the password also ends every session, in case someone else had access.
    const user = await User.findOneAndUpdate(
      { 'passwordReset.tokenHash': hashToken(token), 'passwordReset.expiresAt': { $gt: new Date() } },
      // The link came by email, so using it also confirms the address.
      { $set: { passwordHash, emailVerified: true, sessions: [], passwordReset: { tokenHash: null, expiresAt: null } }, $unset: { emailCode: 1 } },
      { returnDocument: 'after' },
    );
    if (!user) throw new HttpError(400, 'link_expired', 'This link has expired or was already used. Ask for a new one.');
    await startSession(user, res);
    res.json({ user: publicUser(user) });
  });

  return router;
}
