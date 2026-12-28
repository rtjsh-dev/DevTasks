import Link from 'next/link';
import { PageContainer } from '@/components/page-container';
import { buttonClass } from '@/components/ui';

export default function NotFound() {
  return (
    <PageContainer as="main" size="narrow" className="flex min-h-dvh flex-col items-center justify-center gap-6 py-6 text-center">
      <div>
        <h1 className="text-[2rem] leading-10">This page does not exist</h1>
        <p className="mt-2 text-muted">The address may be mistyped, or the page may have moved.</p>
      </div>
      <Link href="/" className={buttonClass({ variant: 'primary' })}>
        Go to the start page
      </Link>
    </PageContainer>
  );
}
