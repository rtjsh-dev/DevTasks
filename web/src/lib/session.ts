import 'server-only';
import { cookies } from 'next/headers';
import { cache } from 'react';
import type { Me } from './types';

/** Whether "Continue with Google" is set up. Logging in by email must work even if this cannot be read. */
export async function hasGoogle(): Promise<boolean> {
  try {
    const response = await fetch(`${process.env.API_URL}/api/auth/methods`, { cache: 'no-store' });
    return response.ok && (await response.json()).google === true;
  } catch {
    return false;
  }
}

/** Who is asking, or null when nobody is logged in. Throws when the API cannot be reached. */
export const getMe = cache(async (): Promise<Me | null> => {
  const jar = await cookies();
  const session = jar.get('devtasks_session');
  if (!session) return null;
  const response = await fetch(`${process.env.API_URL}/api/me`, {
    headers: { cookie: `${session.name}=${session.value}` },
    cache: 'no-store',
  });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(`The API answered ${response.status}.`);
  return response.json();
});
