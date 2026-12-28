'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ChevronDown } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { api, ApiError, messageOf } from '@/lib/api';
import { cx } from '@/lib/cx';
import { dayName, longDate } from '@/lib/dates';
import { refreshTasks, useMe, useTask, useTaskChange, useTaskFocus, useToday } from '@/lib/queries';
import { duration } from '@/lib/focus';
import { isClosed, STATUS_BG, STATUS_LABELS, type Status } from '@/lib/status';
import type { TaskDetail } from '@/lib/types';
import { Due, PriorityText } from '../board/due';
import { MoveMenu } from '../board/move-menu';
import { ConfirmDialog, Dialog } from '../dialog';
import { FocusButton } from '../focus/focus-button';
import { TaskForm } from '../tasks/task-form';
import { useToast } from '../toast';
import { Button, buttonClass, Empty, Loading, LoadError, Notice, Panel, Skeleton, StatusChip } from '../ui';
import { PeoplePanel } from './people-panel';
import { RemindersPanel } from './reminders-panel';

export function TaskView({ id }: { id: string }) {
  const { data, error, refetch } = useTask(id);
  if (data) return <Detail task={data} />;
  if (error instanceof ApiError && error.status === 404) {
    return (
      <Empty
        title="This task does not exist"
        action={
          <Link href="/board" className={buttonClass()}>
            Go to the board
          </Link>
        }
      >
        It may have been deleted.
      </Empty>
    );
  }
  if (error) return <LoadError what="this task" message={messageOf(error)} onRetry={refetch} />;
  return (
    <Loading label="Loading the task">
      <Skeleton className="mb-6 h-24" />
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Skeleton className="h-96" />
        <Skeleton className="h-96" />
      </div>
    </Loading>
  );
}

function Detail({ task }: { task: TaskDetail }) {
  const { id, title, status, archivedAt } = task;
  const router = useRouter();
  const client = useQueryClient();
  const toast = useToast();
  const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null);
  const close = () => setDialog(null);
  const onError = (error: unknown) => toast({ tone: 'error', text: messageOf(error) });

  const move = useMutation({
    mutationFn: (to: Status) => api(`/tasks/${id}/move`, { method: 'PATCH', body: { status: to } }),
    onSuccess: (_data, to) => toast({ text: `Moved to ${STATUS_LABELS[to]}.` }),
    onError,
    onSettled: () => Promise.all([client.invalidateQueries({ queryKey: ['task', id] }), refreshTasks(client)]),
  });
  const archive = useTaskChange(id, (archived: boolean) => api<{ task: TaskDetail }>(`/tasks/${id}`, { method: 'PATCH', body: { archived } }));
  const remove = useMutation({
    mutationFn: () => api(`/tasks/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast({ text: `${title} deleted.` });
      router.push('/board');
      client.removeQueries({ queryKey: ['task', id] });
      return refreshTasks(client);
    },
  });

  return (
    <>
      <Link href="/board" className="mb-2 inline-flex h-10 items-center gap-2 hover:underline">
        <ArrowLeft size={16} aria-hidden /> Board
      </Link>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <h1 className="min-w-0 text-[2rem] leading-10 break-words">{title}</h1>
        <div className="flex flex-wrap items-center gap-2">
          {archivedAt ? (
            <StatusChip status={status} />
          ) : (
            <MoveMenu
              align="start"
              status={status}
              onMove={(to) => move.mutate(to)}
              trigger={
                <button type="button" aria-label={`Status: ${STATUS_LABELS[status]}. Move to another status`} className="flex h-10 items-center gap-2 rounded-slab border border-control/50 pr-2 hover:bg-hover">
                  <StatusChip status={move.isPending ? move.variables : status} className="h-full" />
                  <ChevronDown size={16} aria-hidden />
                </button>
              }
            />
          )}
          {!archivedAt && !isClosed(status) && <FocusButton id={id} title={title} />}
          <Button size="sm" onClick={() => setDialog('edit')}>
            Edit
          </Button>
          <Button size="sm" busy={archive.isPending} onClick={() => archive.mutate(!archivedAt, { onError, onSuccess: () => toast({ text: archivedAt ? 'Restored to the board.' : 'Archived.' }) })}>
            {archivedAt ? 'Restore' : 'Archive'}
          </Button>
          <Button size="sm" onClick={() => setDialog('delete')}>
            Delete
          </Button>
        </div>
      </div>
      {archivedAt && (
        <Notice tone="warning" className="mb-4">
          This task is archived. It is hidden from the board and sends no reminders.
        </Notice>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[2fr_1fr]">
        <div className="flex min-w-0 flex-col gap-4">
          <Facts task={task} />
          <Panel title="Notes">
            {task.notes ? (
              <p className="max-w-prose break-words whitespace-pre-wrap">{task.notes}</p>
            ) : (
              <p className="text-muted">No notes yet. Select Edit to add some.</p>
            )}
          </Panel>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <RemindersPanel taskId={id} />
          <PeoplePanel task={task} />
          <Timeline task={task} />
        </div>
      </div>

      <Dialog open={dialog === 'edit'} onClose={close} title="Edit task" wide fixedFooter>
        <TaskForm task={task} onDone={close} />
      </Dialog>
      <ConfirmDialog
        open={dialog === 'delete'}
        onClose={close}
        title="Delete this task?"
        description={`${title} is removed with its people, notes and reminders. This cannot be undone. Archive it instead to keep it in your progress.`}
        action="Delete task"
        busy={remove.isPending}
        error={remove.error ? messageOf(remove.error) : undefined}
        onConfirm={() => remove.mutate()}
      />
    </>
  );
}

function Facts({ task }: { task: TaskDetail }) {
  const { id, day, time, due, status, priority, place, tags } = task;
  const today = useToday();
  const { data: focus } = useTaskFocus(id);
  const facts: [string, ReactNode][] = [
    ['Day', day && dayName(day, today)],
    ['Start time', time],
    ['Due date', due && <Due due={due} status={status} today={today} />],
    ['Priority', <PriorityText key="priority" priority={priority} />],
    ['Place', place],
    ['Focus time', focus && (focus.seconds ? duration(focus.seconds) : <span className="text-muted">None yet</span>)],
  ];
  return (
    <section aria-label="Details" className="rounded-panel bg-surface p-4 sm:p-6">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="break-words">{value || <span className="text-muted">Not set</span>}</dd>
          </div>
        ))}
      </dl>
      {tags.length > 0 && (
        <ul aria-label="Tags" className="mt-4 flex flex-wrap gap-2 border-t pt-4">
          {tags.map((tag) => (
            <li key={tag}>
              <Link href={`/board?tag=${encodeURIComponent(tag)}`} className="flex h-8 items-center rounded-slab bg-hover px-3 text-sm hover:underline">
                {tag}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Timeline({ task }: { task: TaskDetail }) {
  const { user } = useMe();
  const moves = [...task.statusHistory].reverse();
  return (
    <Panel title="Timeline">
      <ol>
        {moves.map(({ from, to, at }, index) => (
          <li key={`${at}-${to}`} className="relative flex gap-4 pb-4 last:pb-0">
            {index < moves.length - 1 && <span aria-hidden className="absolute top-4 bottom-0 left-[7px] border-l" />}
            <span aria-hidden className={cx('relative mt-1 size-4 shrink-0 rounded-full', STATUS_BG[to])} />
            <div>
              <p className="font-bold">{from ? `Moved to ${STATUS_LABELS[to]}` : `Added to ${STATUS_LABELS[to]}`}</p>
              <p className="text-sm text-muted">{longDate(at, user.timeZone)}</p>
            </div>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
