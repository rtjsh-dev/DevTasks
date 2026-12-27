'use client';

import { useRouter } from 'next/navigation';
import { useMemo, type ReactNode } from 'react';
import { messageOf } from '@/lib/api';
import { cx } from '@/lib/cx';
import { shortDate } from '@/lib/dates';
import { useAnalytics, useTasks, useToday } from '@/lib/queries';
import { KEPT_ON_BOARD_DAYS, onBoard } from '@/lib/status';
import type { Analytics } from '@/lib/types';
import { Stacks } from '../stacks/stacks';
import { Loading, LoadError, PageHeader, Panel, Skeleton, StatusChip } from '../ui';
import { NoTasks } from './no-tasks';

const percent = (value: number) => `${Math.round(value * 100)}%`;
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const days = (value: number) => (value < 1 ? '< 1 day' : value < 10 ? `${Number(value.toFixed(1))} days` : `${Math.round(value)} days`);

const Bar = ({ share, className }: { share: number; className?: string }) => (
  <div className={cx('h-6 min-w-0 flex-1', className)}>
    <div className="h-full rounded-r-slab bg-primary" style={{ width: `${share * 100}%` }} />
  </div>
);

const Nothing = ({ children }: { children: ReactNode }) => <p className="max-w-prose text-muted">{children}</p>;

/** Everything on the board now, as blocks. */
function CurrentStatuses() {
  const router = useRouter();
  const { data, error, refetch } = useTasks({});
  const blocks = useMemo(() => (data ?? []).filter((task) => onBoard(task)).sort((a, b) => a.position - b.position), [data]);
  if (!data && error) return <LoadError what="your tasks" message={messageOf(error)} onRetry={refetch} />;
  if (!data) return <Skeleton className="h-72 sm:h-80" />;
  if (!blocks.length) return <Nothing>There is nothing on your board right now.</Nothing>;
  return (
    <Stacks
      layout="row"
      blocks={blocks}
      nameOf={({ title }) => title}
      onSelect={({ id }, named) => {
        if (!named) return false;
        router.push(`/tasks/${id}`);
      }}
      hint={`Each block is one task on your board. Select it to open it, or drag to look around. Tasks finished or dropped more than ${KEPT_ON_BOARD_DAYS} days ago are left out.`}
      className="h-72 sm:h-80"
    />
  );
}

function WeeklyChart({ weeks, today }: { weeks: Analytics['perWeek']; today: string }) {
  const highest = Math.max(...weeks.map(({ count }) => count));
  // Round the axis up to an even number, so the middle line is a whole count too.
  const top = Math.max(2, Math.ceil(highest / 2) * 2);
  return (
    <>
      <div className="flex gap-2" aria-hidden>
        <div className="flex h-48 w-6 flex-col justify-between text-right text-sm text-muted tabular-nums">
          {[top, top / 2, 0].map((tick) => (
            <span key={tick} className="-my-3">
              {tick}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative flex h-48 items-stretch">
            {[0, 50, 100].map((line) => (
              <span key={line} className="absolute inset-x-0 border-t" style={{ top: `${line}%` }} />
            ))}
            {weeks.map(({ weekStart, count }) => (
              <div key={weekStart} className="group relative flex flex-1 items-end justify-center">
                <div className="relative w-3/5 max-w-6 rounded-t-slab bg-primary group-hover:bg-primary/75" style={{ height: `${(count / top) * 100}%` }} />
                <p className="pointer-events-none absolute bottom-full z-10 mb-1 hidden rounded-slab bg-surface px-3 py-2 text-sm shadow-float whitespace-nowrap group-hover:block group-first:left-0 group-last:right-0">
                  <strong>{plural(count, 'task')} finished</strong>
                  <br />
                  Week of {shortDate(weekStart, today)}
                </p>
              </div>
            ))}
          </div>
          <div className="mt-2 flex text-sm text-muted">
            {weeks.map(({ weekStart }, index) => (
              <span key={weekStart} className={cx('flex min-w-0 flex-1 justify-center whitespace-nowrap', index % 2 === 0 && 'max-lg:invisible', index % 4 !== 3 && 'max-sm:invisible')}>
                {shortDate(weekStart, today)}
              </span>
            ))}
          </div>
        </div>
      </div>
      <details className="mt-4">
        <summary className="inline-flex h-10 items-center underline">Show as a table</summary>
        <table className="mt-2 w-full max-w-sm text-left">
          <thead>
            <tr className="border-b">
              <th scope="col" className="py-2">Week of</th>
              <th scope="col" className="py-2 text-right">Finished</th>
            </tr>
          </thead>
          <tbody>
            {weeks.map(({ weekStart, count }) => (
              <tr key={weekStart} className="border-b last:border-b-0">
                <th scope="row" className="py-2 font-normal">{shortDate(weekStart, today)}</th>
                <td className="py-2 text-right tabular-nums">{count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}

function StatusTimes({ statusTimes }: Pick<Analytics, 'statusTimes'>) {
  const longest = Math.max(...statusTimes.map(({ averageDays }) => averageDays ?? 0));
  return (
    <table className="w-full text-left">
      <caption className="sr-only">Average time in each status</caption>
      <thead className="sr-only">
        <tr>
          <th scope="col">Status</th>
          <th scope="col">Average time</th>
        </tr>
      </thead>
      <tbody>
        {statusTimes.map(({ status, averageDays, moves }) => (
          <tr key={status}>
            <th scope="row" className="w-px py-1 pr-4">
              <StatusChip status={status} className="w-full" />
            </th>
            <td className="py-1">
              {averageDays === null ? (
                <span className="text-muted">No moves out of this status yet</span>
              ) : (
                <span className="flex items-center gap-3" title={`From ${plural(moves, 'move')}`}>
                  <Bar share={averageDays / longest} />
                  <strong className="w-20 shrink-0 text-right sm:w-24">{days(averageDays)}</strong>
                </span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Tags({ tags }: Pick<Analytics, 'tags'>) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left">
        <caption className="sr-only">Finished tasks by tag</caption>
        <thead>
          <tr className="border-b">
            <th scope="col" className="py-2 pr-4">Tag</th>
            <th scope="col" className="py-2 pr-4 text-right">Tasks</th>
            <th scope="col" className="py-2 pr-4 text-right">Done</th>
            <th scope="col" className="w-1/2 py-2">Share done</th>
          </tr>
        </thead>
        <tbody>
          {tags.map(({ tag, total, done, doneRate }) => (
            <tr key={tag} className="border-b last:border-b-0">
              <th scope="row" className="py-2 pr-4 font-normal">{tag}</th>
              <td className="py-2 pr-4 text-right tabular-nums">{total}</td>
              <td className="py-2 pr-4 text-right tabular-nums">{done}</td>
              <td className="py-2">
                <span className="flex items-center gap-3">
                  <Bar share={doneRate} className="max-sm:hidden" />
                  <strong className="w-12 text-right tabular-nums">{percent(doneRate)}</strong>
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Dashboard({ data }: { data: Analytics }) {
  const today = useToday();
  const { totals } = data;
  if (!totals.tracked) return <NoTasks filtered={false} />;
  return (
    <>
      <p className="mb-6 max-w-3xl text-2xl leading-8">
        {totals.done ? `You have finished ${plural(totals.done, 'task')}.` : 'You have not finished a task yet.'} {plural(totals.open, 'is', 'are')} still open.
      </p>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title="Where your tasks are now" className="lg:col-span-2">
          <CurrentStatuses />
        </Panel>
        <Panel title="Tasks finished per week" className="lg:col-span-2">
          <WeeklyChart weeks={data.perWeek} today={today} />
        </Panel>
        <Panel title="Average time in each status">
          <StatusTimes statusTimes={data.statusTimes} />
        </Panel>
        <Panel title="Progress by tag">
          {data.tags.length ? <Tags tags={data.tags} /> : <Nothing>This fills in when you add tasks.</Nothing>}
        </Panel>
      </div>
    </>
  );
}

export function AnalyticsView() {
  const { data, error, refetch } = useAnalytics();
  return (
    <div className="w-full max-w-7xl">
      <PageHeader title="Analytics" />
      {data ? (
        <Dashboard data={data} />
      ) : error ? (
        <LoadError what="your analytics" message={messageOf(error)} onRetry={refetch} />
      ) : (
        <Loading label="Loading your analytics">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Skeleton className="h-80 lg:col-span-2" />
            <Skeleton className="h-64" />
            <Skeleton className="h-64" />
          </div>
        </Loading>
      )}
    </div>
  );
}
