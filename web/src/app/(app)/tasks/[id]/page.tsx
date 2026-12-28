import type { Metadata } from 'next';
import { TaskView } from '@/components/detail/task-view';
import { PageContainer } from '@/components/page-container';

export const metadata: Metadata = { title: 'Task' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <PageContainer>
      <TaskView id={id} />
    </PageContainer>
  );
}
