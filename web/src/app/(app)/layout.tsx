import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { KeptTasksImport } from '@/components/landing/kept-tasks';
import { AppFrame } from '@/components/shell/app-frame';
import { getMe } from '@/lib/session';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const me = await getMe();
  if (!me) redirect('/login');
  if (!me.user.emailVerified) redirect('/verify-email');
  return (
    <AppFrame me={me}>
      <KeptTasksImport />
      {children}
    </AppFrame>
  );
}
