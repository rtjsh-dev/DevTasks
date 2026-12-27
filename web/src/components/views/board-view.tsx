'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { messageOf } from '@/lib/api';
import { useFilters } from '@/lib/filters';
import { useMoveCard, useTasks, useToday } from '@/lib/queries';
import { KEPT_ON_BOARD_DAYS, onBoard, STATUSES, type Status } from '@/lib/status';
import { useAddTask } from '../tasks/add-task';
import { FilterBar } from '../tasks/filter-bar';
import { Board } from '../board/board';
import { BoardStairs } from '../board/board-stairs';
import { Loading, LoadError, Skeleton } from '../ui';
import { NoTasks } from './no-tasks';

const linkTo = (id: string) => `/tasks/${id}`;

export function BoardView() {
  const today = useToday();
  const { filters: allFilters } = useFilters();
  // The board never shows archived cards, even when the table does.
  const { archived, ...filters } = allFilters;
  const { data, error, refetch, isPlaceholderData } = useTasks(filters);
  const moveCard = useMoveCard();
  const add = useAddTask();
  // Finished and dropped tasks leave the board after a week, so it does not fill up with them.
  const cards = useMemo(() => data?.filter((task) => onBoard(task)), [data]);
  const older = (data?.length ?? 0) - (cards?.length ?? 0);
  const move = (id: string, status: Status, beforeId: string | null) => {
    const card = data?.find((other) => other.id === id);
    if (card) moveCard({ card, status, beforeId });
  };

  return (
    <>
      <h1 className="sr-only">Board</h1>
      <FilterBar />
      {data ? (
        data.length || Object.keys(filters).length ? (
          <>
            {!data.length && (
              <p role="status" className="mb-4">
                Nothing matches these filters.
              </p>
            )}
            {cards?.length ? <BoardStairs tasks={cards} onMove={move} /> : null}
            <Board
              cards={cards ?? []}
              today={today}
              linkTo={linkTo}
              onAdd={add}
              onMove={move}
              className={`min-h-72 sm:h-[calc(100dvh-15rem)] md:h-auto md:flex-1 md:basis-0 ${isPlaceholderData ? 'opacity-60' : ''}`}
            />
            {older > 0 && (
              <p className="mt-2 text-sm text-muted">
                {older === 1 ? '1 task' : `${older} tasks`} finished or dropped more than {KEPT_ON_BOARD_DAYS} days ago {older === 1 ? 'is' : 'are'} in the{' '}
                {/* With the same filters, so what was searched for is there. */}
                <Link href={`/table?${new URLSearchParams(allFilters)}`} className="underline">
                  Table
                </Link>
                .
              </p>
            )}
          </>
        ) : (
          <NoTasks filtered={false} />
        )
      ) : error ? (
        <LoadError what="your board" message={messageOf(error)} onRetry={refetch} />
      ) : (
        <Loading label="Loading your board">
          <div className="flex gap-3 overflow-hidden">
            {STATUSES.map((column) => (
              <div key={column} className="flex min-w-52 flex-1 flex-col gap-2">
                <Skeleton className="h-12" />
                <Skeleton className="h-32" />
                <Skeleton className="h-32" />
              </div>
            ))}
          </div>
        </Loading>
      )}
    </>
  );
}
