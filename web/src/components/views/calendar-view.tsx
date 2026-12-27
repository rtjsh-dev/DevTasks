'use client';

import { ChevronLeft, ChevronRight, Flag } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { messageOf } from '@/lib/api';
import { cx } from '@/lib/cx';
import { monthGrid, monthName, relativeDay, shiftMonth, shortDate } from '@/lib/dates';
import { useFilters } from '@/lib/filters';
import { useTasks, useToday } from '@/lib/queries';
import { STATUS_BG, STATUS_LABELS, STATUSES } from '@/lib/status';
import type { Task } from '@/lib/types';
import { FilterBar } from '../tasks/filter-bar';
import { Button, Empty, IconButton, Loading, LoadError, PageHeader, Skeleton } from '../ui';

interface Entry {
  key: string;
  day: string;
  /** Empty when it has no start time, and for due dates, which last all day. */
  time: string;
  kind: 'planned' | 'due';
  task: Task;
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const VISIBLE = 3;
const KIND_LABELS = { planned: 'Planned', due: 'Due' };

function entriesOf(tasks: Task[]) {
  const byDay = new Map<string, Entry[]>();
  const add = (entry: Entry) => byDay.set(entry.day, [...(byDay.get(entry.day) ?? []), entry]);
  for (const task of tasks) {
    // Given up on, so it no longer has a place in the month.
    if (task.status === 'dropped') continue;
    if (task.day) add({ key: `${task.id}-day`, day: task.day, time: task.time, kind: 'planned', task });
    if (task.due && task.due !== task.day) add({ key: `${task.id}-due`, day: task.due, time: '', kind: 'due', task });
  }
  // Due dates first, then the tasks of the day in the order they start.
  for (const entries of byDay.values()) entries.sort((a, b) => (a.kind === b.kind ? a.time.localeCompare(b.time) : a.kind === 'due' ? -1 : 1));
  return byDay;
}

function EntryLink({ entry: { task, kind, time } }: { entry: Entry }) {
  const isDone = task.status === 'done';
  return (
    <Link
      href={`/tasks/${task.id}`}
      title={`${KIND_LABELS[kind]}: ${task.title} (${STATUS_LABELS[task.status]})`}
      className={cx('flex items-start gap-2 rounded-slab px-2 py-1 text-sm hover:underline', kind === 'planned' ? cx('text-on-stage', STATUS_BG[task.status]) : 'bg-hover')}
    >
      {kind === 'due' && <Flag size={14} className="mt-1.5 shrink-0" aria-hidden />}
      {time && <span className="font-bold">{time}</span>}
      <span className={cx('min-w-0 break-words', isDone && 'line-through')}>
        <span className="sr-only">{KIND_LABELS[kind]}: </span>
        {task.title}
        {isDone && <span className="sr-only"> (done)</span>}
      </span>
    </Link>
  );
}

export function CalendarView() {
  const today = useToday();
  const { filters: allFilters } = useFilters();
  const { archived, ...filters } = allFilters;
  const { data, error, refetch } = useTasks(filters);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [openDay, setOpenDay] = useState<string | null>(null);

  const byDay = useMemo(() => entriesOf(data ?? []), [data]);
  const agenda = [...byDay].filter(([day]) => day.startsWith(month)).sort(([a], [b]) => (a < b ? -1 : 1));

  return (
    <>
      <PageHeader title={monthName(month)}>
        <Button size="sm" onClick={() => setMonth(today.slice(0, 7))}>
          This month
        </Button>
        <IconButton label="Previous month" className="border border-control/50" onClick={() => setMonth(shiftMonth(month, -1))}>
          <ChevronLeft size={20} aria-hidden />
        </IconButton>
        <IconButton label="Next month" className="border border-control/50" onClick={() => setMonth(shiftMonth(month, 1))}>
          <ChevronRight size={20} aria-hidden />
        </IconButton>
      </PageHeader>
      <FilterBar />
      {!data && error && <LoadError what="your calendar" message={messageOf(error)} onRetry={refetch} />}
      {!data && !error && (
        <Loading label="Loading your calendar">
          <Skeleton className="h-[36rem]" />
        </Loading>
      )}
      {data && (
        <>
          <p className="mb-2 flex flex-wrap items-center gap-x-6 gap-y-1 text-sm text-muted">
            <span className="flex items-center gap-2">
              <Flag size={14} aria-hidden /> Due date
            </span>
            {STATUSES.filter((status) => status !== 'dropped').map((status) => (
              <span key={status} className="flex items-center gap-2">
                <span aria-hidden className={cx('size-3.5 rounded-[3px]', STATUS_BG[status])} /> {STATUS_LABELS[status]}
              </span>
            ))}
          </p>

          <table className="hidden w-full table-fixed border-collapse bg-surface md:table">
            <caption className="sr-only">Tasks in {monthName(month)}</caption>
            <thead>
              <tr>
                {DAYS.map((day) => (
                  <th key={day} scope="col" className="border-b bg-ground p-2 text-left text-sm font-normal text-muted">
                    <span aria-hidden>{day.slice(0, 3)}</span>
                    <span className="sr-only">{day}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {monthGrid(month).map((week) => (
                <tr key={week[0]}>
                  {week.map((day) => {
                    const entries = byDay.get(day) ?? [];
                    const shown = openDay === day ? entries : entries.slice(0, VISIBLE);
                    const isToday = day === today;
                    return (
                      <td key={day} aria-current={isToday ? 'date' : undefined} className="h-28 border p-2 align-top">
                        <span
                          className={cx(
                            'mb-1 inline-flex h-6 min-w-6 rounded-slab items-center justify-center text-sm',
                            isToday ? 'bg-primary px-1 font-bold text-on-primary' : !day.startsWith(month) && 'text-muted opacity-60',
                          )}
                        >
                          {Number(day.slice(8))}
                        </span>
                        <ul className="flex flex-col gap-1">
                          {shown.map((entry) => (
                            <li key={entry.key}>
                              <EntryLink entry={entry} />
                            </li>
                          ))}
                        </ul>
                        {entries.length > shown.length && (
                          <button type="button" onClick={() => setOpenDay(day)} className="mt-1 h-8 text-sm underline">
                            {entries.length - shown.length} more
                          </button>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>

          <div className="md:hidden">
            {agenda.length ? (
              <ol className="flex flex-col gap-4">
                {agenda.map(([day, entries]) => (
                  <li key={day}>
                    <h2 className="mb-1 text-lg">
                      {shortDate(day, today)} <span className="font-normal text-muted">{relativeDay(day, today)}</span>
                    </h2>
                    <ul className="flex flex-col gap-1">
                      {entries.map((entry) => (
                        <li key={entry.key}>
                          <EntryLink entry={entry} />
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ol>
            ) : (
              <Empty title={`Nothing in ${monthName(month)}`}>Tasks with a day or a due date show up here.</Empty>
            )}
          </div>
        </>
      )}
    </>
  );
}
