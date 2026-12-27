import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { SignupForm } from '@/components/auth-forms';
import { getMe, hasGoogle } from '@/lib/session';

export const metadata: Metadata = { title: 'Create an account' };

export default async function Page() {
  if (await getMe()) redirect('/board');
  return (
    <>
      <h1 className="text-[2rem] leading-10">Create an account</h1>
      <p className="mt-2 mb-8 text-lg text-muted">A name, an email and a password, and your board is ready.</p>
      <SignupForm google={await hasGoogle()} />
      <p className="mt-6">
        Already have an account?{' '}
        <Link href="/login" className="font-bold underline">
          Log in
        </Link>
      </p>
    </>
  );
}
