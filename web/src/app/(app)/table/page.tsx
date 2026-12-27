import type { Metadata } from 'next';
import { Suspense } from 'react';
import { TableView } from '@/components/views/table-view';

export const metadata: Metadata = { title: 'Table' };

export default function Page() {
  return (
    <Suspense>
      <TableView />
    </Suspense>
  );
}
