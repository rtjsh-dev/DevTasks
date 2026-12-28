'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useSyncExternalStore } from 'react';
import { columnsOf } from '@/lib/board';
import { cx } from '@/lib/cx';
import type { Status } from '@/lib/status';
import type { Task } from '@/lib/types';
import { DragHint, Stacks } from '../stacks/stacks';
import { Button } from '../ui';

/** Set once someone asks for the stairs on this device. Until then they are put away. */
const KEY = 'board-stairs-shown';
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const isShown = () => localStorage.getItem(KEY) !== null;
const setShown = (shown: boolean) => {
  if (shown) localStorage.setItem(KEY, 'yes');
  else localStorage.removeItem(KEY);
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
    <section aria-label="3D stairs" className={cx('mb-4', shown && 'stairs-stage relative rounded-panel border p-3 sm:px-5 sm:pb-4')}>
      <div className={cx('flex justify-end', shown && 'sm:absolute sm:top-3 sm:right-3 sm:z-20')}>
        <Button size="sm" aria-expanded={shown} onClick={() => setShown(!shown)}>
          {shown ? 'Hide 3D stairs' : 'Show 3D stairs'}
        </Button>
      </div>
      {shown && (
        <Stacks
          layout="stairs"
          sway
          lively
          blocks={blocks}
          nameOf={({ title }) => title}
          onSelect={({ id }, named) => {
            // The first tap on a touch screen only shows the name.
            if (!named) return false;
            router.push(`/tasks/${id}`);
          }}
          onMove={({ id }, status) => onMove(id, status, columnsOf(blocks)[status][0] ?? null)}
          hint={<DragHint select="open it" />}
          className="h-64 md:h-104"
        />
      )}
    </section>
  );
}
