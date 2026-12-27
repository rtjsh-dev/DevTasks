'use client';

import { createContext, use, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { applyMove, columnsOf } from '@/lib/board';
import { addDays, deviceTimeZone, todayIn } from '@/lib/dates';
import { keepTasks, useKeptTasks, type KeptTask } from '@/lib/kept-tasks';
import type { Status } from '@/lib/status';
import { Board } from '../board/board';
import type { BoardCard } from '../board/card';
import { Segmented } from '../choices';
import { DragHint, Stacks } from '../stacks/stacks';
import { SAMPLE_OPTIONS, samplesOf, type SampleDay } from './samples';

interface Landing {
  cards: BoardCard[];
  own: KeptTask[];
  today: string;
  sample: SampleDay;
  setSample: (sample: SampleDay) => void;
  move: (id: string, status: Status, beforeId: string | null) => void;
  /** Puts a task on top of its column. */
  add: (task: Omit<KeptTask, 'id' | 'position'>) => void;
  remove: (id: string) => void;
  /** The status a phone should show, set anew each time a task is added. */
  shown?: { status: Status };
  /** The status chosen in the form. */
  status: Status;
  setStatus: (status: Status) => void;
}
const LandingContext = createContext<Landing | null>(null);
export const useLanding = () => use(LandingContext)!;

const startOf = (sample: SampleDay) => samplesOf(sample).map((task, position) => ({ ...task, id: `${sample}-${position}`, position }));

const never = () => () => {};
/** Today where the visitor is. */
export const useDeviceToday = () => todayIn(useSyncExternalStore(never, deviceTimeZone, () => 'UTC'));

/** Everything on the start page works on the same tasks: the made-up ones, and those the visitor adds. */
export function LandingProvider({ children }: { children: ReactNode }) {
  const today = useDeviceToday();
  const [sample, setSample] = useState<SampleDay>('student');
  const [samples, setSamples] = useState(() => startOf('student'));
  const own = useKeptTasks();
  const [shown, setShown] = useState<{ status: Status }>();
  const [status, setStatus] = useState<Status>('todo');

  const landing = useMemo<Landing>(() => {
    const cards: BoardCard[] = [
      ...samples.map(({ on = 0, due, time = '', priority = 'medium', ...task }) => ({
        ...task,
        priority,
        time,
        day: on === null ? null : addDays(today, on),
        due: due === undefined ? null : addDays(today, due),
      })),
      ...own.map((task) => ({ ...task, priority: 'medium' as const, isOwn: true })),
    ];
    return {
      cards,
      own,
      today,
      sample,
      shown,
      status,
      setStatus,
      setSample: (next) => {
        setSample(next);
        setSamples(startOf(next));
      },
      move: (id, to, beforeId) => {
        const moved = applyMove(cards, id, to, beforeId).find((card) => card.id === id);
        if (!moved) return;
        const place = { status: to, position: moved.position };
        if (moved.isOwn) keepTasks(own.map((task) => (task.id === id ? { ...task, ...place } : task)));
        else setSamples((list) => list.map((card) => (card.id === id ? { ...card, ...place } : card)));
      },
      add: (task) => {
        const top = Math.min(0, ...cards.map(({ position }) => position)) - 1024;
        keepTasks([{ ...task, id: `own-${Date.now()}`, position: top }, ...own]);
        setShown({ status: task.status });
      },
      remove: (id) => keepTasks(own.filter((task) => task.id !== id)),
    };
  }, [samples, own, today, sample, shown, status]);
  return <LandingContext value={landing}>{children}</LandingContext>;
}

export function SamplePicker({ className }: { className?: string }) {
  const { sample, setSample } = useLanding();
  return <Segmented legend="A sample day" name="sample" options={SAMPLE_OPTIONS} defaultValue={sample} onChange={(value) => setSample(value as SampleDay)} className={className} />;
}

/** Where a selected block goes. Finished and dropped tasks only move when dragged. */
const NEXT: Partial<Record<Status, Status>> = { todo: 'doing', doing: 'done', waiting: 'done' };

export function LandingStairs({ className }: { className?: string }) {
  const { cards, move } = useLanding();
  return (
    <Stacks
      layout="stairs"
      sway
      blocks={cards}
      nameOf={({ title }) => title}
      onSelect={({ id, status }) => {
        const next = NEXT[status];
        if (!next) return false;
        move(id, next, columnsOf(cards)[next][0] ?? null);
      }}
      onMove={({ id }, status) => move(id, status, columnsOf(cards)[status][0] ?? null)}
      hint={<DragHint select="move it up one" />}
      className={className}
    />
  );
}

export function LandingBoard() {
  const { cards, today, move, shown, setStatus } = useLanding();
  return (
    <Board
      cards={cards}
      today={today}
      onMove={move}
      show={shown}
      onAdd={(status) => {
        setStatus(status);
        document.getElementById('title')?.focus();
      }}
      className="min-h-72 sm:h-[28rem]"
    />
  );
}
