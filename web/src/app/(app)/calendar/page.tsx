import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PageContainer } from '@/components/page-container';
import { CalendarView } from '@/components/views/calendar-view';

export const metadata: Metadata = { title: 'Calendar' };

export default function Page() {
  return (
    <PageContainer>
      <Suspense>
        <CalendarView />
      </Suspense>
    </PageContainer>
  );
}
