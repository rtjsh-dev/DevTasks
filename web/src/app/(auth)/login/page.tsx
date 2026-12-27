import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/auth-forms';
import { GoogleProblem, GoogleSignIn } from '@/components/google-button';
import { getMe, hasGoogle } from '@/lib/session';

export const metadata: Metadata = { title: 'Log in' };

export default async function Page({ searchParams }: { searchParams: Promise<{ google?: string | string[] }> }) {
  // Set when Google sign-in sends someone back here with a problem.
  const query = await searchParams;
  const problem = query.google === undefined ? undefined : String(query.google);
  if (!problem && (await getMe())) redirect('/board');
  const google = await hasGoogle();
  return (
    <>
      <h1 className="text-[2rem] leading-10">Log in</h1>
      <p className="mt-2 mb-8 text-lg text-muted">Your tasks are where you left them.</p>
      {google && problem && <GoogleProblem problem={problem} />}
      <LoginForm />
      {google && <GoogleSignIn />}
      <p className="mt-8 border-t pt-8">
        New here?{' '}
        <Link href="/signup" className="font-bold underline">
          Create an account
        </Link>
        , or{' '}
        <Link href="/#try" className="font-bold underline">
          try the board first
        </Link>
        .
      </p>
    </>
  );
}
