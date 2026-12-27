import { createHash } from 'node:crypto';
import { z } from 'zod';
import { config } from '../config.js';
import { newToken } from '../lib/crypto.js';
import { User } from '../models/user.js';
import { sendMail } from './mail.js';

/** Why signing in did not work. The login page has a sentence for each. */
export type GoogleProblem = 'cancelled' | 'failed' | 'unverified' | 'email_taken' | 'busy';

export class GoogleError extends Error {
  constructor(readonly problem: GoogleProblem, detail: string = problem) {
    super(detail);
  }
}

/** Kept in a cookie while the person is at Google, so only the browser that started can finish. */
export const attemptSchema = z.object({ state: z.string(), nonce: z.string(), verifier: z.string(), timeZone: z.string() });
export type Attempt = z.output<typeof attemptSchema>;

export const googleEnabled = () => Boolean(config.GOOGLE_CLIENT_ID && config.GOOGLE_CLIENT_SECRET);

/** Goes through the web app, so the session cookie lands on its domain. */
const redirectUri = `${config.WEB_URL}/api/auth/google/callback`;

export function startGoogle(choices: Pick<Attempt, 'timeZone'>) {
  const attempt: Attempt = { state: newToken(), nonce: newToken(), verifier: newToken(), ...choices };
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: config.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state: attempt.state,
    nonce: attempt.nonce,
    code_challenge: createHash('sha256').update(attempt.verifier).digest('base64url'),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  }).toString();
  return { attempt, url: url.toString() };
}

const claimsSchema = z.object({
  iss: z.enum(['https://accounts.google.com', 'accounts.google.com']),
  aud: z.string(),
  exp: z.number(),
  nonce: z.string(),
  sub: z.string().min(1).max(255),
  email: z.string().trim().toLowerCase().pipe(z.email()),
  // Google's documentation shows this both as a boolean and as text.
  email_verified: z.union([z.boolean(), z.string()]).optional().transform((value) => value === true || value === 'true'),
  name: z.string().trim().catch(''),
  /** The organisation's domain, for Google Workspace accounts. */
  hd: z.string().optional(),
});
type Claims = z.output<typeof claimsSchema>;

/** Swaps the one-time code for the person's details. */
export async function readGoogleAccount(code: string, attempt: Attempt): Promise<Claims> {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      code,
      client_id: config.GOOGLE_CLIENT_ID!,
      client_secret: config.GOOGLE_CLIENT_SECRET!,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
      code_verifier: attempt.verifier,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const body = (await response.json().catch(() => null)) as { id_token?: unknown; error?: unknown } | null;
  if (!response.ok) throw new GoogleError('failed', `Google answered ${response.status} ${String(body?.error ?? '')}`);

  // The token comes straight from Google over HTTPS, so its signature needs no separate check.
  const payload = String(body?.id_token ?? '').split('.')[1] ?? '';
  let json: unknown = null;
  try {
    json = JSON.parse(Buffer.from(payload, 'base64url').toString());
  } catch {
    // Handled below, together with a token of the wrong shape.
  }
  const { data: claims } = claimsSchema.safeParse(json);
  if (!claims) throw new GoogleError('failed', 'The ID token could not be read');
  if (claims.aud !== config.GOOGLE_CLIENT_ID || claims.nonce !== attempt.nonce || claims.exp * 1000 <= Date.now()) {
    throw new GoogleError('failed', 'The ID token is not for this sign-in');
  }
  return claims;
}

/** Finds the person's account, joins it to an existing one with the same email, or creates it. */
export async function findOrCreateGoogleUser(claims: Claims, { timeZone }: Pick<Attempt, 'timeZone'>) {
  // The id never changes, but an email can move to somebody else.
  const known = await User.findOne({ googleId: claims.sub });
  if (known) return known;
  if (!claims.email_verified) throw new GoogleError('unverified');

  const existing = await User.findOne({ email: claims.email });
  if (!existing) {
    return User.create({
      googleId: claims.sub,
      email: claims.email,
      emailVerified: true,
      name: (claims.name || claims.email.split('@')[0]!).slice(0, 80),
      timeZone,
    });
  }

  // For other addresses, Google only knows who owned them when they were added.
  const googleRunsTheAddress = claims.email.endsWith('@gmail.com') || Boolean(claims.hd);
  if (!googleRunsTheAddress) throw new GoogleError('email_taken');
  if (existing.emailVerified) {
    const joined = await User.findOneAndUpdate({ _id: existing._id, googleId: null }, { googleId: claims.sub }, { returnDocument: 'after' });
    if (!joined) throw new GoogleError('email_taken');
    return joined;
  }
  // Nobody has shown that they own this email. Whoever set the password may be someone else,
  // so it stops working, and so does every session that was started with it.
  const joined = await User.findOneAndUpdate(
    { _id: existing._id, googleId: null },
    {
      $set: { googleId: claims.sub, emailVerified: true, passwordHash: null, sessions: [], passwordReset: { tokenHash: null, expiresAt: null } },
      $unset: { emailCode: 1 },
    },
    { returnDocument: 'after' },
  );
  if (!joined) throw new GoogleError('email_taken');
  sendMail({
    to: joined.email,
    subject: 'You now log in to DevTasks with Google',
    lines: [`Hi ${joined.name},`, 'Your account is now connected to Google. For your safety, the old password no longer works.'],
    action: { label: 'Choose a new password', url: `${config.WEB_URL}/forgot-password` },
    footer: 'You only need a password if you also want to log in without Google.',
  }).catch((error) => console.error('Google connection email failed:', error));
  return joined;
}
