import Link from 'next/link';
import { buttonClass } from '@/components/ui';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-start justify-center gap-6 p-6">
      <div>
        <h1 className="text-[2rem] leading-10">This page does not exist</h1>
        <p className="mt-2 text-muted">The address may be mistyped, or the page may have moved.</p>
      </div>
      <Link href="/" className={buttonClass({ variant: 'primary' })}>
        Go to the start page
      </Link>
    </main>
  );
}
