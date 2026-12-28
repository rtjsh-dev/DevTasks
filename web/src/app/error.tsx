'use client';

import { PageContainer } from '@/components/page-container';
import { Button } from '@/components/ui';

export default function ErrorPage() {
  return (
    <PageContainer as="main" size="narrow" className="flex min-h-dvh flex-col items-center justify-center gap-6 py-6 text-center">
      <div>
        <h1 className="text-[2rem] leading-10">DevTasks could not load</h1>
        <p className="mt-2 text-muted">The server did not answer. Your data is safe. Try again in a minute.</p>
      </div>
      <Button variant="primary" onClick={() => window.location.reload()}>
        Reload the page
      </Button>
    </PageContainer>
  );
}
