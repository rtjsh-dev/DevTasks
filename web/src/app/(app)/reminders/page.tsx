import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PageContainer } from '@/components/page-container';
import { RemindersView } from '@/components/views/reminders-view';

export const metadata: Metadata = { title: 'Reminders' };

export default function Page() {
  return (
    <PageContainer size="narrow">
      <Suspense>
        <RemindersView />
      </Suspense>
    </PageContainer>
  );
}
