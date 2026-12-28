import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PageContainer } from '@/components/page-container';
import { AnalyticsView } from '@/components/views/analytics-view';

export const metadata: Metadata = { title: 'Analytics' };

export default function Page() {
  return (
    <PageContainer>
      <Suspense>
        <AnalyticsView />
      </Suspense>
    </PageContainer>
  );
}
