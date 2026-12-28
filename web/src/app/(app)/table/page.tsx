import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PageContainer } from '@/components/page-container';
import { TableView } from '@/components/views/table-view';

export const metadata: Metadata = { title: 'Table' };

export default function Page() {
  return (
    <PageContainer>
      <Suspense>
        <TableView />
      </Suspense>
    </PageContainer>
  );
}
