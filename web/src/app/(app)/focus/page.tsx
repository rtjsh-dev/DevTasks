import type { Metadata } from 'next';
import { PageContainer } from '@/components/page-container';
import { FocusView } from '@/components/focus/focus-view';

export const metadata: Metadata = { title: 'Focus' };

export default function Page() {
  return (
    <PageContainer>
      <FocusView />
    </PageContainer>
  );
}
