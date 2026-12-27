'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { Popover } from 'radix-ui';
import Link from 'next/link';
import { useState } from 'react';
import { api, messageOf } from '@/lib/api';
import { cx } from '@/lib/cx';
import { dateAndTime } from '@/lib/dates';
import { useMe, useNotifications } from '@/lib/queries';
import { IconButton } from '../ui';

export function NotificationBell() {
  const { user } = useMe();
  const client = useQueryClient();
  const { data, error } = useNotifications();
  const [open, setOpen] = useState(false);
  const reload = () => client.invalidateQueries({ queryKey: ['notifications'] });
  const read = useMutation({ mutationFn: (id: string) => api(`/notifications/${id}/read`, { method: 'PATCH' }), onSettled: reload });
  const readAll = useMutation({ mutationFn: () => api('/notifications/read-all', { method: 'POST' }), onSettled: reload });
  const unread = data?.unread ?? 0;

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <IconButton label={unread ? `Notifications, ${unread} unread` : 'Notifications'} className="relative">
          <Bell size={20} aria-hidden />
          {unread > 0 && (
            <span aria-hidden className="absolute top-0 right-0 min-w-5 rounded-slab bg-danger px-1 text-center text-xs leading-5 font-bold text-on-stage">
              {unread > 99 ? '99+' : unread}
            </span>
          )}
        </IconButton>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={4} collisionPadding={8} aria-label="Notifications" className="z-50 w-[min(24rem,calc(100vw-1rem))] rounded-panel border bg-surface text-ink shadow-float">
          <div className="flex h-14 items-center justify-between border-b px-4">
            <h2 className="text-lg">Notifications</h2>
            {unread > 0 && (
              <button type="button" onClick={() => readAll.mutate()} className="h-10 underline">
                Mark all as read
              </button>
            )}
          </div>
          {error && <p className="p-4">{messageOf(error)}</p>}
          {data && !data.notifications.length && (
            <p className="p-4 text-muted">Nothing yet. Reminders show up here.</p>
          )}
          <ul className="max-h-96 overflow-y-auto">
            {data?.notifications.map(({ id, title, body, createdAt, readAt, taskId }) => (
              <li key={id} className="border-b last:border-b-0">
                <Link
                  href={taskId ? `/tasks/${taskId}` : '/reminders'}
                  onClick={() => {
                    setOpen(false);
                    if (!readAt) read.mutate(id);
                  }}
                  className="flex gap-3 p-4 outline-offset-[-2px] hover:bg-hover"
                >
                  <span aria-hidden className={cx('mt-2 size-2 shrink-0 rounded-full', !readAt && 'bg-primary')} />
                  <span className="min-w-0">
                    <span className={cx('block break-words', !readAt && 'font-bold')}>
                      {title}
                      {!readAt && <span className="sr-only"> (unread)</span>}
                    </span>
                    {body && <span className="block text-sm break-words">{body}</span>}
                    <span className="block text-sm text-muted">{dateAndTime(createdAt, user.timeZone)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Popover.Close asChild>
            <Link href="/reminders" className="block border-t p-4 font-bold outline-offset-[-2px] hover:bg-hover">
              See all reminders
            </Link>
          </Popover.Close>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
