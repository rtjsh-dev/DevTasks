'use client';

import { Button } from '@/components/ui';

export default function ErrorPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-start justify-center gap-6 p-6">
      <div>
        <h1 className="text-[2rem] leading-10">DevTasks could not load</h1>
        <p className="mt-2 text-muted">The server did not answer. Your data is safe. Try again in a minute.</p>
      </div>
      <Button variant="primary" onClick={() => window.location.reload()}>
        Reload the page
      </Button>
    </main>
  );
}
