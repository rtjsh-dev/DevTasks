'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useSyncExternalStore } from 'react';
import { columnsOf } from '@/lib/board';
import type { Status } from '@/lib/status';
import type { Task } from '@/lib/types';
import { DragHint, Stacks } from '../stacks/stacks';
import { Button } from '../ui';

/** Whether this device wants the stairs put away. */
const KEY = 'board-stairs-hidden';
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const isShown = () => !localStorage.getItem(KEY);
const setShown = (shown: boolean) => {
  if (shown) localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, 'yes');
  listeners.forEach((listener) => listener());
};

interface BoardStairsProps {
  tasks: Task[];
  onMove: (id: string, status: Status, beforeId: string | null) => void;
}

/** The same tasks as the board below, as 3D stairs. */
export function BoardStairs({ tasks, onMove }: BoardStairsProps) {
  const router = useRouter();
  const shown = useSyncExternalStore(subscribe, isShown, () => false);
  // In the order of the board, so the first card of a column lies on top of its stack.
  const blocks = useMemo(() => [...tasks].sort((a, b) => a.position - b.position), [tasks]);
  return (
    <section aria-label="3D stairs" className="mb-4">
      <div className="flex justify-end">
        <Button size="sm" aria-expanded={shown} onClick={() => setShown(!shown)}>
          {shown ? 'Hide 3D stairs' : 'Show 3D stairs'}
        </Button>
      </div>
      {shown && (
        <Stacks
          layout="stairs"
          blocks={blocks}
          nameOf={({ title }) => title}
          onSelect={({ id }, named) => {
            // The first tap on a touch screen only shows the name.
            if (!named) return false;
            router.push(`/tasks/${id}`);
          }}
          onMove={({ id }, status) => onMove(id, status, columnsOf(blocks)[status][0] ?? null)}
          hint={<DragHint select="open it" />}
          className="h-64 md:h-80"
        />
      )}
    </section>
  );
}
