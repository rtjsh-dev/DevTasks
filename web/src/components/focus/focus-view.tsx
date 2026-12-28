'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { messageOf } from '@/lib/api';
import { cx } from '@/lib/cx';
import { dateAndTime, dayAndWeekday } from '@/lib/dates';
import { clock, duration, MODE_LABELS, MODES, remainingAt, SESSIONS_PER_ROUND, type Mode, type Timer } from '@/lib/focus';
import { focusTimer, useFocusTimer } from '@/lib/focus-store';
import { useFocusOverview, useMe, useMoveCard, useTasks } from '@/lib/queries';
import { isClosed, STATUS_LABELS, type Status } from '@/lib/status';
import type { FocusOverview } from '@/lib/types';
import { Segmented } from '../choices';
import { Button, buttonClass, Loading, LoadError, PageHeader, Panel, SelectField, Skeleton, StatusChip } from '../ui';

const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`;

const Fill = ({ share, className }: { share: number; className: string }) => (
  <span className={cx('absolute inset-0 origin-bottom', className)} style={{ transform: `scaleY(${share})` }} />
);

/** One step for each session until the long break. The step you are on fills up, and in a break the ground does. */
function Stairs({ timer, progress }: { timer: Timer; progress: number }) {
  const { mode, finished } = timer;
  const focusing = mode === 'focus';
  // In a break the block rests on the last finished step.
  const at = Math.min(SESSIONS_PER_ROUND - 1, focusing ? finished : Math.max(0, finished - 1));
  const left = SESSIONS_PER_ROUND - finished;
  return (
    <div className="w-full max-w-sm">
      <div aria-hidden className="flex h-40 items-end pt-8">
        {Array.from({ length: SESSIONS_PER_ROUND }, (_, step) => (
          <div key={step} className="relative flex-1" style={{ height: `${((step + 1) / SESSIONS_PER_ROUND) * 100}%` }}>
            {step === at && (
              <span
                className={cx('absolute bottom-full left-1/2 mb-[5px] h-4 w-10 -translate-x-1/2 rounded-slab border', focusing ? 'bg-doing' : 'bg-waiting')}
                style={{ boxShadow: `0 5px 0 color-mix(in srgb, var(--color-${focusing ? 'doing' : 'waiting'}) 75%, #1d2233)` }}
              />
            )}
            <div className="relative h-full overflow-hidden rounded-t-slab border border-b-0 border-control/50 bg-ground">
              {step < finished && <Fill share={1} className="bg-done" />}
              {focusing && step === at && step >= finished && <Fill share={progress} className="bg-doing" />}
            </div>
          </div>
        ))}
      </div>
      <div aria-hidden className="relative h-3 overflow-hidden rounded-b-slab border border-control/50 bg-ground">
        <span className="absolute inset-0 origin-left bg-waiting" style={{ transform: `scaleX(${focusing ? 0 : progress})` }} />
      </div>
      <p className="mt-3 text-center text-muted">{left > 0 ? `${plural(left, 'more session')} until a long break` : 'Four sessions done. Take a long break.'}</p>
    </div>
  );
}

const GROUPS: Status[] = ['doing', 'todo', 'waiting'];

function TaskChoice({ task }: Pick<Timer, 'task'>) {
  const { data } = useTasks({});
  const move = useMoveCard();
  const tasks = data ?? [];
  const chosen = tasks.find(({ id }) => id === task?.id);
  const isListed = chosen && !isClosed(chosen.status);
  const choose = (id: string) => {
    const next = tasks.find((other) => other.id === id);
    focusTimer.chooseTask(next ? { id: next.id, title: next.title } : null);
  };
  return (
    <div className="w-full max-w-sm">
      <SelectField label="What are you working on?" name="task" value={task?.id ?? ''} onChange={({ target }) => choose(target.value)}>
        <option value="">No task</option>
        {task && !isListed && <option value={task.id}>{chosen?.title ?? task.title}</option>}
        {GROUPS.map((status) => {
          const group = tasks.filter((other) => other.status === status);
          return (
            group.length > 0 && (
              <optgroup key={status} label={STATUS_LABELS[status]}>
                {group.map(({ id, title }) => (
                  <option key={id} value={id}>
                    {title}
                  </option>
                ))}
              </optgroup>
            )
          );
        })}
      </SelectField>
      {chosen && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <StatusChip status={chosen.status} />
          <Link href={`/tasks/${chosen.id}`} className="flex h-10 items-center px-2 underline">
            Open task
          </Link>
          {isListed && (
            <button type="button" onClick={() => move({ card: chosen, status: 'done', beforeId: null })} className="ml-auto h-10 px-2 underline">
              Move to Done
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function TimerPanel({ timer, now }: { timer: Timer; now: number }) {
  const { mode, status, total, task } = timer;
  const remaining = remainingAt(timer, now);
  const isIdle = status === 'idle';
  const isRunning = status === 'running';
  return (
    <section aria-label="Timer" className="flex flex-col items-center gap-6 rounded-panel bg-surface px-4 py-6 sm:p-8">
      <Segmented
        legend="Session type"
        name="mode"
        className="w-full max-w-sm"
        options={MODES.map((value) => [value, MODE_LABELS[value]] as const)}
        value={mode}
        disabled={!isIdle}
        onChange={(value) => focusTimer.chooseMode(value as Mode)}
      />
      <p role="timer" aria-label="Time left" className="text-[clamp(5rem,24vw,8rem)] leading-none font-medium tracking-tight tabular-nums">
        {clock(remaining)}
      </p>
      <Stairs timer={timer} progress={1 - remaining / total} />
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={focusTimer.reset} disabled={isIdle} className="max-sm:px-4">
          Reset
        </Button>
        <Button variant="primary" onClick={isRunning ? focusTimer.pause : focusTimer.start} className="min-w-36">
          {isRunning ? 'Pause' : status === 'paused' ? 'Resume' : mode === 'focus' ? 'Start focus' : 'Start break'}
        </Button>
        <Button onClick={focusTimer.skip} className="max-sm:px-4">Skip</Button>
      </div>
      <TaskChoice task={task} />
    </section>
  );
}

/** "1 h 25", short enough to stand above a narrow bar. */
const barLabel = (seconds: number) => duration(seconds).replace(/( h \d+) min$/, '$1');

function Week({ week }: Pick<FocusOverview, 'week'>) {
  const longest = Math.max(...week.map(({ seconds }) => seconds), 1);
  return (
    <ol className="flex h-44 gap-1">
      {week.map(({ day, seconds }, index) => (
        <li key={day} className="flex min-w-0 flex-1 flex-col items-center justify-end text-center text-sm">
          <span className="mb-1 text-xs leading-4 whitespace-nowrap text-muted">{seconds ? barLabel(seconds) : <span className="sr-only">None</span>}</span>
          <span aria-hidden className={cx('w-3/5 max-w-8 rounded-t-slab', seconds ? 'bg-primary' : 'bg-line')} style={{ height: `${(seconds / longest) * 60}%`, minHeight: 2 }} />
          <span className={cx('mt-2', index === week.length - 1 ? 'font-bold' : 'text-muted')}>{dayAndWeekday(day).slice(0, 3)}</span>
        </li>
      ))}
    </ol>
  );
}

function Recent({ recent }: Pick<FocusOverview, 'recent'>) {
  const { user } = useMe();
  if (!recent.length) return <p className="text-muted">Sessions show up here when they end, or when you stop one after at least a minute.</p>;
  return (
    <ul>
      {recent.map(({ id, taskId, title, startedAt, seconds, completed }) => (
        <li key={id} className="flex items-baseline justify-between gap-4 border-b py-3 first:pt-0 last:border-b-0 last:pb-0">
          <span className="min-w-0 break-words">
            {taskId ? (
              <Link href={`/tasks/${taskId}`} className="hover:underline">
                {title}
              </Link>
            ) : (
              title || 'No task'
            )}
            <span className="block text-sm text-muted">{dateAndTime(startedAt, user.timeZone)}</span>
          </span>
          <span className="shrink-0 text-right">
            {duration(seconds)}
            {!completed && <span className="block text-sm text-muted">Stopped early</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Overview({ children }: { children: (data: FocusOverview) => ReactNode }) {
  const { data, error, refetch } = useFocusOverview();
  if (data) return children(data);
  if (error) return <LoadError what="your focus time" message={messageOf(error)} onRetry={refetch} />;
  return (
    <Loading label="Loading your focus time">
      <Skeleton className="mb-4 h-64" />
      <Skeleton className="h-64" />
    </Loading>
  );
}

export function FocusView() {
  const state = useFocusTimer();
  return (
    <>
      <PageHeader title="Focus">
        <Link href="/settings" className={buttonClass({ size: 'sm' })}>
          Change lengths
        </Link>
      </PageHeader>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[3fr_2fr]">
        {state ? <TimerPanel {...state} /> : <Skeleton className="h-[42rem]" />}
        <div className="flex min-w-0 flex-col gap-4">
          <Overview>
            {({ today, week, streak, recent }) => (
              <>
                <Panel title="Your focus time">
                  <p className="mb-6">
                    {today.seconds
                      ? `${duration(today.seconds)} today, with ${plural(today.completed, 'session')} finished.`
                      : 'No focus time yet today.'}{' '}
                    {streak ? `Your streak is ${plural(streak, 'day')}.` : 'Finish a session to start a streak.'}
                  </p>
                  <Week week={week} />
                </Panel>
                <Panel title="Recent sessions">
                  <Recent recent={recent} />
                </Panel>
              </>
            )}
          </Overview>
        </div>
      </div>
    </>
  );
}
