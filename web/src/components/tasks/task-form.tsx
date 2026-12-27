'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import Link from 'next/link';
import { useId, useRef, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { api, ApiError, messageOf } from '@/lib/api';
import { cx } from '@/lib/cx';
import { dayName } from '@/lib/dates';
import { refreshTasks, useTags, useToday } from '@/lib/queries';
import { STATUS_LABELS, type Status } from '@/lib/status';
import type { TaskDetail, TaskFields } from '@/lib/types';
import { Segmented, StatusPills } from '../choices';
import { DialogBody, DialogFooter } from '../dialog';
import { useToast } from '../toast';
import { Button, Notice, TextAreaField, TextField } from '../ui';

type FormValues = TaskFields & { notes: string };

const BLANK: FormValues = { title: '', day: null, time: '', due: null, place: '', tags: [], priority: 'medium', notes: '' };

const PRIORITY_OPTIONS = [
  ['high', 'High'],
  ['medium', 'Medium'],
  ['low', 'Low'],
] as const;

function readForm(form: HTMLFormElement) {
  const data = new FormData(form);
  const text = (name: string) => String(data.get(name) ?? '').trim();
  return {
    title: text('title'),
    day: text('day') || null,
    time: text('time'),
    due: text('due') || null,
    place: text('place'),
    tags: text('tags').split(',').map((tag) => tag.trim()).filter(Boolean),
    priority: text('priority') as TaskFields['priority'],
    notes: text('notes'),
    // Only a new task has this. Later it is moved instead.
    ...(data.has('status') && { status: text('status') as Status }),
  };
}

interface Duplicate {
  id: string;
  title: string;
  day: string | null;
  status: Status;
}

interface TaskFormProps {
  /** Leave out to add a new task. */
  task?: TaskDetail;
  initialStatus?: Status;
  onDone: () => void;
}

/** Goes in a `Dialog` with `fixedFooter`. */
export function TaskForm({ task, initialStatus, onDone }: TaskFormProps) {
  const client = useQueryClient();
  const toast = useToast();
  const today = useToday();
  const tags = useTags();
  const formRef = useRef<HTMLFormElement>(null);
  const formId = useId();
  const moreRef = useRef<HTMLDivElement>(null);
  const moreId = useId();
  // An existing task is opened to change something, and that is often in here.
  const [showMore, setShowMore] = useState(Boolean(task));
  // Most new tasks are for today.
  const [values] = useState<FormValues>(() => task ?? { ...BLANK, day: today });
  const [status, setStatus] = useState<Status>(initialStatus ?? 'todo');

  const save = useMutation({
    mutationFn: ({ fields, allowDuplicate }: { fields: ReturnType<typeof readForm>; allowDuplicate?: boolean }) =>
      task
        ? api<{ task: TaskDetail }>(`/tasks/${task.id}`, { method: 'PATCH', body: fields })
        : api<{ task: TaskDetail }>('/tasks', { method: 'POST', body: { ...fields, allowDuplicate } }),
    onSuccess: ({ task: saved }) => {
      client.setQueryData(['task', saved.id], saved);
      void refreshTasks(client);
      toast({ text: task ? 'Changes saved.' : `${saved.title} added to ${STATUS_LABELS[saved.status]}.` });
      onDone();
    },
    onError: (error) => {
      const first = error instanceof ApiError && Object.keys(error.fields)[0];
      // One wrong tag comes back as "tags.2".
      const field = first && formRef.current?.querySelector<HTMLElement>(`[name="${first}"], [name="${first.split('.')[0]}"]`);
      if (!field) return;
      reveal(field);
      field.focus();
    },
  });

  /** A field under "More details" cannot get the focus or show a message while it is folded away. */
  const reveal = (field: Element) => {
    if (moreRef.current?.contains(field)) flushSync(() => setShowMore(true));
  };
  const submit = (allowDuplicate?: boolean) => {
    const form = formRef.current;
    if (!form) return;
    const wrong = form.querySelector(':invalid:not(fieldset)');
    if (wrong) reveal(wrong);
    if (form.reportValidity()) save.mutate({ fields: readForm(form), allowDuplicate });
  };
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    submit();
  };

  const errors = save.error instanceof ApiError ? save.error.fields : {};
  const errorUnder = (name: string) => errors[name] ?? Object.entries(errors).find(([field]) => field.startsWith(`${name}.`))?.[1];
  const duplicates =
    save.error instanceof ApiError && save.error.code === 'duplicate' ? (save.error.details.duplicates as Duplicate[]) : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col [--corner:8px] [&_:is(input,select,textarea):focus-visible]:border-primary">
      <DialogBody>
        {/* Checked in submit(), which first opens the part with the mistake. */}
        <form id={formId} ref={formRef} onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Task" name="title" required maxLength={200} data-autofocus placeholder="Pay the internet bill" defaultValue={values.title} error={errors.title} className="sm:col-span-2" />
            <TextField label="Day" name="day" type="date" optional hint="The day you plan to do it." defaultValue={values.day ?? ''} error={errors.day} />
            <TextField label="Start time" name="time" type="time" optional hint="You get a reminder before it." defaultValue={values.time} error={errors.time} />
            {!task && <StatusPills value={status} onChange={setStatus} className="sm:col-span-2" />}
          </div>

          <button
            type="button"
            aria-expanded={showMore}
            aria-controls={moreId}
            onClick={() => setShowMore(!showMore)}
            className="flex min-h-12 items-center justify-between gap-4 rounded-slab border border-control/50 px-4 py-2 text-left hover:bg-hover"
          >
            <span>
              <span className="font-bold">More details</span>
              {!showMore && <span className="block text-sm text-muted">Priority, due date, place, tags and notes</span>}
            </span>
            <ChevronDown size={20} aria-hidden className={cx('shrink-0 transition-transform', showMore && 'rotate-180')} />
          </button>

          {/* Hidden and not removed, so what was typed stays and is saved. */}
          <div ref={moreRef} id={moreId} hidden={!showMore} className="grid gap-4 sm:grid-cols-2">
            <Segmented legend="Priority" name="priority" options={PRIORITY_OPTIONS} defaultValue={values.priority} />
            <TextField label="Due date" name="due" type="date" optional defaultValue={values.due ?? ''} error={errors.due} />
            <TextField label="Place" name="place" optional maxLength={120} defaultValue={values.place} error={errors.place} className="sm:col-span-2" />
            <TextField
              label="Tags"
              name="tags"
              optional
              list="known-tags"
              hint="Separate tags with commas, for example home, work."
              defaultValue={values.tags.join(', ')}
              error={errorUnder('tags')}
              className="sm:col-span-2"
            />
            <datalist id="known-tags">{tags.data?.map((tag) => <option key={tag} value={tag} />)}</datalist>
            <TextAreaField label="Notes" name="notes" optional maxLength={20000} defaultValue={values.notes} error={errors.notes} className="sm:col-span-2" />
          </div>
        </form>
      </DialogBody>

      <DialogFooter>
        {duplicates ? (
          <Notice tone="warning" className="mb-3 max-h-[40dvh] overflow-y-auto">
            <p className="font-bold">You already have this task.</p>
            <ul className="my-2">
              {duplicates.map(({ id, title, day, status }) => (
                <li key={id}>
                  <Link href={`/tasks/${id}`} onClick={onDone} className="underline outline-on-stage">
                    {title}
                  </Link>{' '}
                  ({day ? `${dayName(day, today)}, ` : ''}
                  {STATUS_LABELS[status]})
                </li>
              ))}
            </ul>
            <Button size="sm" busy={save.isPending} onClick={() => submit(true)} className="border-on-stage text-on-stage outline-on-stage">
              Add it anyway
            </Button>
          </Notice>
        ) : (
          save.error && (
            <Notice tone="error" className="mb-3">
              {messageOf(save.error)}
            </Notice>
          )
        )}
        <div className="flex gap-2">
          <Button type="submit" form={formId} variant="primary" busy={save.isPending} className="max-sm:flex-1">
            {task ? 'Save changes' : 'Add task'}
          </Button>
          <Button onClick={onDone}>Cancel</Button>
        </div>
      </DialogFooter>
    </div>
  );
}
