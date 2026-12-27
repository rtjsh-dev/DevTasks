'use client';

import { Plus } from 'lucide-react';
import { useState } from 'react';
import { messageOf } from '@/lib/api';
import { useReminders } from '@/lib/queries';
import type { Reminder } from '@/lib/types';
import { Dialog } from '../dialog';
import { ReminderForm, ReminderItem } from '../reminders';
import { Button, Empty, Loading, LoadError, PageHeader, Skeleton } from '../ui';

const GROUPS: { status: Reminder['status']; title: string }[] = [
  { status: 'due', title: 'Needs your attention' },
  { status: 'scheduled', title: 'Coming up' },
  { status: 'done', title: 'Done recently' },
];

export function RemindersView() {
  const { data, error, refetch } = useReminders();
  const [adding, setAdding] = useState(false);
  return (
    <div className="w-full max-w-4xl">
      <PageHeader title="Reminders">
        <Button size="sm" onClick={() => setAdding(true)}>
          <Plus size={16} aria-hidden /> Add reminder
        </Button>
      </PageHeader>
      <Dialog open={adding} onClose={() => setAdding(false)} title="Add reminder">
        <ReminderForm onDone={() => setAdding(false)} />
      </Dialog>
      {!data && error && <LoadError what="your reminders" message={messageOf(error)} onRetry={refetch} />}
      {!data && !error && (
        <Loading label="Loading your reminders">
          <div className="flex flex-col gap-2">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-20" />
            ))}
          </div>
        </Loading>
      )}
      {data?.length === 0 && (
        <Empty title="No reminders yet">
          DevTasks adds one when a task has a due date or a start time, or has been waiting for a few days. You can also add your own.
        </Empty>
      )}
      {data &&
        GROUPS.map(({ status, title }) => {
          const reminders = data.filter((reminder) => reminder.status === status);
          if (!reminders.length) return null;
          return (
            <section key={status} className="mb-4 rounded-panel bg-surface px-4 pt-4 sm:px-6">
              <h2 className="text-xl leading-8">
                {title} <span className="font-normal text-muted">{reminders.length}</span>
              </h2>
              <ul>
                {reminders.map((reminder) => (
                  <ReminderItem key={reminder.id} reminder={reminder} />
                ))}
              </ul>
            </section>
          );
        })}
    </div>
  );
}
