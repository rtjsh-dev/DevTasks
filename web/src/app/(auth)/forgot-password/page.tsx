import type { Metadata } from 'next';
import Link from 'next/link';
import { ForgotPasswordForm } from '@/components/auth-forms';

export const metadata: Metadata = { title: 'Reset your password' };

export default function Page() {
  return (
    <>
      <h1 className="text-[2rem] leading-10">Reset your password</h1>
      <p className="mt-2 mb-6 text-muted">Enter the email you signed up with. We send a link to choose a new password.</p>
      <ForgotPasswordForm />
      <p className="mt-6">
        <Link href="/login" className="underline">
          Back to log in
        </Link>
      </p>
    </>
  );
}
