'use client';

import { useState } from 'react';
import { messageOf } from '@/lib/api';
import { useReminders } from '@/lib/queries';
import { Dialog } from '../dialog';
import { ReminderForm, ReminderItem } from '../reminders';
import { Button, Panel, Skeleton } from '../ui';

export function RemindersPanel({ taskId }: { taskId: string }) {
  const { data, error } = useReminders(taskId);
  const [adding, setAdding] = useState(false);
  const open = data?.filter(({ status }) => status !== 'done');
  return (
    <Panel
      title="Reminders"
      action={
        <Button size="sm" onClick={() => setAdding(true)}>
          Add<span className="sr-only"> reminder</span>
        </Button>
      }
    >
      {error && <p role="alert">{messageOf(error)}</p>}
      {!data && !error && <Skeleton className="h-16" />}
      {open?.length === 0 && <p className="text-muted">Nothing planned.</p>}
      {open && open.length > 0 && (
        <ul className="-my-4">
          {open.map((reminder) => (
            <ReminderItem key={reminder.id} reminder={reminder} />
          ))}
        </ul>
      )}
      <Dialog open={adding} onClose={() => setAdding(false)} title="Add reminder">
        <ReminderForm taskId={taskId} onDone={() => setAdding(false)} />
      </Dialog>
    </Panel>
  );
}
