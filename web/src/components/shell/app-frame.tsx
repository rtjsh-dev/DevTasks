import type { ReactNode } from 'react';
import type { Me } from '@/lib/types';
import { AppProviders } from '../providers';
import { AddTaskProvider } from '../tasks/add-task';
import { AppShell } from './app-shell';

/** Everything around a page for someone who is logged in. */
export const AppFrame = ({ me, children }: { me: Me; children: ReactNode }) => (
  <AppProviders me={me}>
    <AddTaskProvider>
      <AppShell>{children}</AppShell>
    </AddTaskProvider>
  </AppProviders>
);
