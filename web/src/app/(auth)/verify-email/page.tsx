import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { VerifyEmailForm } from '@/components/auth-forms';
import { VerifyEmailHelp } from '@/components/verify-email-help';
import { getMe } from '@/lib/session';

export const metadata: Metadata = { title: 'Confirm your email' };

export default async function Page() {
  const me = await getMe();
  if (!me) redirect('/login');
  if (me.user.emailVerified) redirect('/board');
  return (
    <>
      <h1 className="text-[2rem] leading-10">Confirm your email</h1>
      <p className="mt-2 mb-6 text-muted">
        Enter the code we emailed to <strong className="break-words text-ink">{me.user.email}</strong>. It works for 15 minutes.
      </p>
      <VerifyEmailForm />
      <VerifyEmailHelp />
    </>
  );
}
