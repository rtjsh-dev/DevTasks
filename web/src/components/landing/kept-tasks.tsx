'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { api, ApiError, messageOf } from '@/lib/api';
import { keepTasks, takeKeptTasks, useKeptTasks, type KeptTask } from '@/lib/kept-tasks';
import { refreshTasks } from '@/lib/queries';
import { useToast } from '../toast';

const tasksOf = (count: number) => (count === 1 ? '1 task' : `${count} tasks`);

/** Next to the sign-up form, so nobody wonders where the tasks from the start page went. */
export function KeptTasksNote() {
  const { length } = useKeptTasks();
  if (!length) return null;
  return <p className="mb-6 rounded-panel bg-primary/8 px-4 py-3">The {tasksOf(length)} you added will be on your board.</p>;
}

/** Puts the tasks from the start page on the board of the person who just signed up or in. */
export function KeptTasksImport() {
  const client = useQueryClient();
  const toast = useToast();
  useEffect(() => {
    // Each new task goes on top of its column, so the lowest one is sent first.
    const kept = takeKeptTasks().toSorted((a, b) => b.position - a.position);
    if (!kept.length) return;
    void (async () => {
      const waiting: KeptTask[] = [];
      let added = 0;
      let problem = '';
      for (const task of kept) {
        const { title, status, day, time, due } = task;
        try {
          await api('/tasks', { method: 'POST', body: { title, status, day, time, due } });
          added += 1;
        } catch (error) {
          // One that is on the board already is where it should be.
          if (error instanceof ApiError && error.code === 'duplicate') continue;
          problem = messageOf(error);
          waiting.push(task);
        }
      }
      if (waiting.length) keepTasks(waiting);
      if (added) {
        await refreshTasks(client);
        toast({ text: `${tasksOf(added)} from the start page ${added === 1 ? 'is' : 'are'} on your board.` });
      }
      if (problem) toast({ tone: 'error', text: `${tasksOf(waiting.length)} from the start page could not be added. ${problem}` });
    })();
  }, [client, toast]);
  return null;
}
