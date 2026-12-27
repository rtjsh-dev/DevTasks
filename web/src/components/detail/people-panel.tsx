'use client';

import { Pencil } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { api, ApiError, messageOf } from '@/lib/api';
import { useTaskChange } from '@/lib/queries';
import type { Person, TaskDetail } from '@/lib/types';
import { Dialog } from '../dialog';
import { useToast } from '../toast';
import { Button, IconButton, Notice, Panel, TextAreaField, TextField } from '../ui';

export function PeoplePanel({ task }: { task: TaskDetail }) {
  const [editing, setEditing] = useState<Person | 'new' | null>(null);
  const close = () => setEditing(null);
  return (
    <Panel
      title="People"
      action={
        <Button size="sm" onClick={() => setEditing('new')}>
          Add<span className="sr-only"> person</span>
        </Button>
      }
    >
      {task.people.length === 0 && <p className="text-muted">Add who this task involves, so their details are here when you need them.</p>}
      <ul className="flex flex-col gap-4">
        {task.people.map((person) => (
          <li key={person.id} className="flex items-start justify-between gap-2 border-b pb-4 last:border-b-0 last:pb-0">
            <div className="min-w-0 break-words">
              <p>
                <strong>{person.name}</strong>
              </p>
              {person.email && (
                <a href={`mailto:${person.email}`} className="block underline">
                  {person.email}
                </a>
              )}
              {person.phone && (
                <a href={`tel:${person.phone.replace(/[^\d+]/g, '')}`} className="block underline">
                  {person.phone}
                </a>
              )}
              {person.notes && <p className="text-sm whitespace-pre-wrap text-muted">{person.notes}</p>}
            </div>
            <IconButton label={`Edit ${person.name}`} onClick={() => setEditing(person)} className="-mt-2 -mr-2">
              <Pencil size={16} aria-hidden />
            </IconButton>
          </li>
        ))}
      </ul>
      <Dialog open={editing !== null} onClose={close} title={editing === 'new' ? 'Add person' : 'Edit person'}>
        {editing && <PersonForm taskId={task.id} person={editing === 'new' ? undefined : editing} onDone={close} />}
      </Dialog>
    </Panel>
  );
}

function PersonForm({ taskId, person, onDone }: { taskId: string; person?: Person; onDone: () => void }) {
  const toast = useToast();
  const base = `/tasks/${taskId}/people`;
  const save = useTaskChange(taskId, (body: object) =>
    person ? api<{ task: TaskDetail }>(`${base}/${person.id}`, { method: 'PATCH', body }) : api<{ task: TaskDetail }>(base, { method: 'POST', body }),
  );
  const remove = useTaskChange(taskId, () => api<{ task: TaskDetail }>(`${base}/${person!.id}`, { method: 'DELETE' }));
  const error = save.error ?? remove.error;
  const errors = error instanceof ApiError ? error.fields : {};
  const finish = (text: string) => {
    toast({ text });
    onDone();
  };
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    save.mutate(Object.fromEntries(new FormData(event.currentTarget)), { onSuccess: () => finish(person ? 'Person saved.' : 'Person added.') });
  };
  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <TextField label="Name" name="name" required maxLength={120} defaultValue={person?.name} error={errors.name} />
      <TextField label="Email" name="email" type="email" optional defaultValue={person?.email} error={errors.email} />
      <TextField label="Phone" name="phone" type="tel" optional maxLength={40} defaultValue={person?.phone} error={errors.phone} />
      <TextAreaField label="Notes" name="notes" optional rows={3} maxLength={2000} defaultValue={person?.notes} error={errors.notes} />
      {error && !Object.keys(errors).length && <Notice tone="error">{messageOf(error)}</Notice>}
      <div className="mt-2 flex flex-wrap gap-2">
        <Button type="submit" variant="primary" busy={save.isPending}>
          {person ? 'Save person' : 'Add person'}
        </Button>
        <Button onClick={onDone}>Cancel</Button>
        {person && (
          <Button busy={remove.isPending} onClick={() => remove.mutate(undefined, { onSuccess: () => finish('Person removed.') })} className="sm:ml-auto">
            Remove
          </Button>
        )}
      </div>
    </form>
  );
}
