import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BoardView } from '@/components/views/board-view';

export const metadata: Metadata = { title: 'Board' };

export default function Page() {
  return (
    <Suspense>
      <BoardView />
    </Suspense>
  );
}
