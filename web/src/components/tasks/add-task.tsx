'use client';

import { createContext, use, useState, type ReactNode } from 'react';
import type { Status } from '@/lib/status';
import { Dialog } from '../dialog';
import { TaskForm } from './task-form';

const AddContext = createContext<(status?: Status) => void>(() => {});

/** Opens the "Add task" dialog from anywhere in the app. */
export const useAddTask = () => use(AddContext);

export function AddTaskProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ open: boolean; status?: Status }>({ open: false });
  const close = () => setState({ open: false });
  return (
    <AddContext value={(status) => setState({ open: true, status })}>
      {children}
      <Dialog open={state.open} onClose={close} title="Add task" wide fixedFooter>
        <TaskForm initialStatus={state.status} onDone={close} />
      </Dialog>
    </AddContext>
  );
}
