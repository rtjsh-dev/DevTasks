import type { Metadata } from 'next';
import Link from 'next/link';
import { ResetPasswordForm } from '@/components/auth-forms';
import { buttonClass } from '@/components/ui';

export const metadata: Metadata = { title: 'Choose a new password', referrer: 'no-referrer' };

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  if (typeof token !== 'string') {
    return (
      <>
        <h1 className="text-[2rem] leading-10">This link is incomplete</h1>
        <p className="mt-2 mb-6 text-muted">Open the link from the email again, or ask for a new one.</p>
        <Link href="/forgot-password" className={buttonClass({ variant: 'primary' })}>
          Ask for a new link
        </Link>
      </>
    );
  }
  return (
    <>
      <h1 className="text-[2rem] leading-10">Choose a new password</h1>
      <p className="mt-2 mb-6 text-muted">This logs you out everywhere else.</p>
      <ResetPasswordForm token={token} />
      <p className="mt-6">
        <Link href="/forgot-password" className="underline">
          Ask for a new link
        </Link>
      </p>
    </>
  );
}
