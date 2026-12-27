'use client';

import { ArrowDown, ArrowUp, ChevronDown } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { messageOf } from '@/lib/api';
import { cx } from '@/lib/cx';
import { dayOf, relativeDay } from '@/lib/dates';
import { useFilters } from '@/lib/filters';
import { useMe, useMoveCard, useTasks, useToday } from '@/lib/queries';
import { STATUSES } from '@/lib/status';
import type { Task } from '@/lib/types';
import { Due, PriorityText, When } from '../board/due';
import { MoveMenu } from '../board/move-menu';
import { CsvTools } from '../tasks/csv-tools';
import { FilterBar } from '../tasks/filter-bar';
import { Loading, LoadError, PageHeader, Skeleton, StatusChip } from '../ui';
import { NoTasks } from './no-tasks';

const RANK = { low: 0, medium: 1, high: 2 };
const NEVER = '9999';

const COLUMNS = {
  title: { label: 'Task', value: (task: Task) => task.title.toLowerCase() },
  status: { label: 'Status', value: (task: Task) => STATUSES.indexOf(task.status) },
  day: { label: 'Day', value: (task: Task) => (task.day ? `${task.day} ${task.time}` : NEVER) },
  due: { label: 'Due', value: (task: Task) => task.due ?? NEVER },
  priority: { label: 'Priority', value: (task: Task) => -RANK[task.priority] },
  changed: { label: 'Last move', value: (task: Task) => -Date.parse(task.statusChangedAt) },
} as const;
type ColumnKey = keyof typeof COLUMNS;

export function TableView() {
  const { user } = useMe();
  const today = useToday();
  const { filters } = useFilters();
  const { data, error, refetch, isPlaceholderData } = useTasks(filters);
  const moveCard = useMoveCard();
  const [sort, setSort] = useState<{ key: ColumnKey; reverse: boolean }>({ key: 'changed', reverse: false });

  const rows = useMemo(() => {
    const { value } = COLUMNS[sort.key];
    const sign = sort.reverse ? -1 : 1;
    return [...(data ?? [])].sort((a, b) => {
      const [x, y] = [value(a), value(b)];
      return x < y ? -sign : x > y ? sign : 0;
    });
  }, [data, sort]);

  return (
    <>
      <PageHeader title="Table">
        <CsvTools />
      </PageHeader>
      <FilterBar showArchived />
      {!data && error && <LoadError what="your tasks" message={messageOf(error)} onRetry={refetch} />}
      {!data && !error && (
        <Loading label="Loading your tasks">
          <div className="flex flex-col gap-px">
            {Array.from({ length: 8 }, (_, index) => (
              <Skeleton key={index} className="h-14" />
            ))}
          </div>
        </Loading>
      )}
      {data && !data.length && <NoTasks filtered={Object.keys(filters).length > 0} />}
      {rows.length > 0 && (
        <div className={cx('relative overflow-x-auto rounded-panel bg-surface', isPlaceholderData && 'opacity-60')}>
          <table className="w-full min-w-[48rem] text-left">
            <caption className="sr-only">Your tasks. Select a column heading to sort.</caption>
            <thead>
              <tr className="border-b">
                {(Object.keys(COLUMNS) as ColumnKey[]).map((key) => {
                  const active = sort.key === key;
                  const Arrow = sort.reverse ? ArrowUp : ArrowDown;
                  return (
                    <th key={key} scope="col" aria-sort={active ? (sort.reverse ? 'descending' : 'ascending') : undefined} className="p-0">
                      <button
                        type="button"
                        onClick={() => setSort({ key, reverse: active && !sort.reverse })}
                        className="flex h-12 w-full items-center gap-1 px-4 font-bold outline-offset-[-2px] hover:bg-hover"
                      >
                        {COLUMNS[key].label}
                        {active && <Arrow size={16} aria-hidden />}
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map((task) => (
                <tr key={task.id} className="border-b last:border-b-0 hover:bg-hover">
                  <th scope="row" className="px-4 py-2 font-bold">
                    <Link href={`/tasks/${task.id}`} className="hover:underline">
                      {task.title}
                    </Link>
                  </th>
                  <td className="px-4 py-2">
                    {task.archivedAt ? (
                      <span className="flex items-center gap-2">
                        <StatusChip status={task.status} /> Archived
                      </span>
                    ) : (
                      <MoveMenu
                        align="start"
                        status={task.status}
                        onMove={(status) => {
                          const first = data?.find((other) => other.status === status && !other.archivedAt);
                          moveCard({ card: task, status, beforeId: first?.id ?? null });
                        }}
                        trigger={
                          <button type="button" aria-label={`Status of ${task.title}`} className="flex h-10 items-center gap-1">
                            <StatusChip status={task.status} />
                            <ChevronDown size={16} aria-hidden />
                          </button>
                        }
                      />
                    )}
                  </td>
                  <td className="px-4 py-2">
                    {task.day ? <When day={task.day} time={task.time} today={today} /> : <span className="text-muted">None</span>}
                  </td>
                  <td className="px-4 py-2">
                    {task.due ? <Due due={task.due} status={task.status} today={today} /> : <span className="text-muted">None</span>}
                  </td>
                  <td className="px-4 py-2">
                    <PriorityText priority={task.priority} />
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap">{relativeDay(dayOf(task.statusChangedAt, user.timeZone), today)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
