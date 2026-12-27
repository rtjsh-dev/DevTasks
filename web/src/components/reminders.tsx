'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell, Clock, Flag, Hourglass, Play, Trash2 } from 'lucide-react';
import { DateTime } from 'luxon';
import Link from 'next/link';
import type { FormEvent } from 'react';
import { api, ApiError, messageOf } from '@/lib/api';
import { dateAndTime, fromLocalInput } from '@/lib/dates';
import { useMe } from '@/lib/queries';
import type { Reminder } from '@/lib/types';
import { Menu, MenuItem } from './menu';
import { useToast } from './toast';
import { Button, IconButton, Notice, TextField } from './ui';

const ICONS = { deadline: Flag, start: Play, waiting: Hourglass, custom: Bell };
const SNOOZES = [
  { label: 'Tomorrow at 9:00', days: 1 },
  { label: 'In 3 days', days: 3 },
  { label: 'In a week', days: 7 },
];

export function ReminderItem({ reminder }: { reminder: Reminder }) {
  const { user } = useMe();
  const client = useQueryClient();
  const toast = useToast();
  const { id, taskId, type, title, dueAt, eventAt, status } = reminder;
  const Icon = ICONS[type];
  const onSettled = () =>
    Promise.all([client.invalidateQueries({ queryKey: ['reminders'] }), client.invalidateQueries({ queryKey: ['notifications'] })]);
  const onError = (error: unknown) => toast({ tone: 'error', text: messageOf(error) });

  const change = useMutation({
    mutationFn: (body: { status: 'done' } | { snoozeUntil: string }) => api(`/reminders/${id}`, { method: 'PATCH', body }),
    onError,
    onSettled,
  });
  const remove = useMutation({ mutationFn: () => api(`/reminders/${id}`, { method: 'DELETE' }), onError, onSettled });

  const snooze = (days: number) => {
    const until = DateTime.now().setZone(user.timeZone).plus({ days }).startOf('day').set({ hour: 9 });
    change.mutate({ snoozeUntil: until.toUTC().toISO()! });
    toast({ text: `Snoozed until ${dateAndTime(until.toISO()!, user.timeZone)}.` });
  };

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b py-4 last:border-b-0">
      <Icon size={20} className="shrink-0 self-start sm:mt-1" aria-hidden />
      <div className="min-w-0 flex-1 basis-64">
        <p className="font-bold break-words">
          {taskId ? (
            <Link href={`/tasks/${taskId}`} className="hover:underline">
              {title}
            </Link>
          ) : (
            title
          )}
        </p>
        <p className="text-sm text-muted">
          {type === 'start' && eventAt ? `Starts ${dateAndTime(eventAt, user.timeZone)}. ` : ''}
          {status === 'done' ? 'Done' : `${status === 'due' ? 'Reminded' : 'Reminds you'} ${dateAndTime(dueAt, user.timeZone)}`}
          {/* Planned by the app itself, and dropped as soon as the task moves on. */}
          {type === 'waiting' && status === 'due' && '. Suggested because it has not moved'}
          {type === 'waiting' && status === 'scheduled' && ' if it is still waiting then'}
        </p>
      </div>
      {status !== 'done' && (
        <div className="flex items-center gap-2">
          <Button size="sm" busy={change.isPending} onClick={() => change.mutate({ status: 'done' })}>
            Mark as done
          </Button>
          <Menu
            trigger={
              <IconButton label={`Snooze ${title}`} className="border border-control/50">
                <Clock size={18} aria-hidden />
              </IconButton>
            }
          >
            {SNOOZES.map(({ label, days }) => (
              <MenuItem key={days} onSelect={() => snooze(days)}>
                {label}
              </MenuItem>
            ))}
          </Menu>
        </div>
      )}
      {status === 'done' && (
        <IconButton label={`Delete ${title}`} disabled={remove.isPending} onClick={() => remove.mutate()}>
          <Trash2 size={18} aria-hidden />
        </IconButton>
      )}
    </li>
  );
}

export function ReminderForm({ taskId, onDone }: { taskId?: string; onDone: () => void }) {
  const { user } = useMe();
  const client = useQueryClient();
  const toast = useToast();
  const create = useMutation({
    mutationFn: (body: { title: string; dueAt: string; taskId?: string }) => api('/reminders', { method: 'POST', body }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['reminders'] });
      toast({ text: 'Reminder added.' });
      onDone();
    },
  });
  const errors = create.error instanceof ApiError ? create.error.fields : {};
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    create.mutate({ title: String(data.get('title')), dueAt: fromLocalInput(String(data.get('dueAt')), user.timeZone), taskId });
  };
  const tomorrow = DateTime.now().setZone(user.timeZone).plus({ days: 1 }).toFormat("yyyy-MM-dd'T09:00'");

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <TextField label="Remind me to" name="title" required maxLength={200} placeholder="Call the bank" error={errors.title} />
      <TextField label="Date and time" name="dueAt" type="datetime-local" required defaultValue={tomorrow} hint={`In ${user.timeZone.replaceAll('_', ' ')} time.`} error={errors.dueAt} />
      {create.error && !Object.keys(errors).length && <Notice tone="error">{messageOf(create.error)}</Notice>}
      <div className="mt-2 flex flex-wrap gap-2">
        <Button type="submit" variant="primary" busy={create.isPending}>
          Add reminder
        </Button>
        <Button onClick={onDone}>Cancel</Button>
      </div>
    </form>
  );
}
