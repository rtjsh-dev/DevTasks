'use client';

import { X } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { MAX_KEPT } from '@/lib/kept-tasks';
import { STATUS_LABELS } from '@/lib/status';
import { StatusPills } from '../choices';
import { Button, buttonClass, TextField } from '../ui';
import { useLanding } from './landing';

const countOf = (count: number) => (count === 1 ? 'task' : `${count} tasks`);

/** A visitor's own task goes on the board of the start page, and into their account later. */
export function OwnTaskForm({ next }: { next: 'signup' | 'board' }) {
  const { own, add, remove, status, setStatus, today } = useLanding();
  const [message, setMessage] = useState('');
  const isFull = own.length >= MAX_KEPT;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const text = (name: string) => String(data.get(name) ?? '').trim();
    const title = text('title');
    add({ title, status, day: today, time: text('time'), due: text('due') || null });
    setMessage(`${title} is on the board, under ${STATUS_LABELS[status]}.`);
    form.reset();
    // Ready for the next one. On a phone the keyboard would cover the board.
    if (matchMedia('(pointer: fine)').matches) form.querySelector<HTMLElement>('[name="title"]')?.focus({ preventScroll: true });
  };

  return (
    <div className="rounded-panel border bg-surface p-4 [--corner:8px] md:p-6">
      <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-4">
        <TextField label="Task" name="title" required maxLength={200} pattern=".*\S.*" title="Enter the task" autoComplete="off" placeholder="Pay the internet bill" className="md:col-span-2" />
        <TextField label="Start time today" name="time" type="time" optional />
        <TextField label="Due date" name="due" type="date" optional />
        <StatusPills value={status} onChange={setStatus} className="md:col-span-3" />
        <Button type="submit" variant="primary" disabled={isFull} className="self-end">
          Put it on the board
        </Button>
      </form>
      <p role="status" className={message || isFull ? 'mt-4' : undefined}>
        {isFull ? `That is ${MAX_KEPT}, the most you can add here.` : message}
      </p>
      {own.length > 0 && (
        <div className="mt-4 flex flex-col gap-4 border-t pt-4 lg:flex-row lg:items-center lg:justify-between">
          <ul aria-label="Tasks you added" className="flex flex-wrap gap-2">
            {own.map(({ id, title }) => (
              <li key={id} className="flex max-w-full items-center rounded-full border bg-ground pl-3 text-sm">
                <span className="truncate">{title}</span>
                <button type="button" onClick={() => remove(id)} aria-label={`Remove ${title}`} className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-hover">
                  <X size={16} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          <Link href={next === 'signup' ? '/signup' : '/board'} className={buttonClass({}, 'shrink-0')}>
            {next === 'signup' ? `Sign up and keep your ${countOf(own.length)}` : `Put your ${countOf(own.length)} on your board`}
          </Link>
        </div>
      )}
    </div>
  );
}
