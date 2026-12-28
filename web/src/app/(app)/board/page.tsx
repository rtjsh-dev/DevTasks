import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PageContainer } from '@/components/page-container';
import { BoardView } from '@/components/views/board-view';

export const metadata: Metadata = { title: 'Board' };

export default function Page() {
  return (
    <PageContainer className="flex flex-1 flex-col">
      <Suspense>
        <BoardView />
      </Suspense>
    </PageContainer>
  );
}
