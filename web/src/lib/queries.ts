'use client';

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import { useCallback } from 'react';
import { useToast } from '@/components/toast';
import { api, messageOf } from './api';
import { applyMove } from './board';
import { todayIn } from './dates';
import { toQuery, type Filters } from './filters';
import { STATUS_LABELS, type Status } from './status';
import type { Analytics, FocusOverview, Me, Notification, Reminder, Task, TaskDetail } from './types';

export const useMe = () => {
  const { data } = useQuery({ queryKey: ['me'], queryFn: () => api<Me>('/me'), staleTime: 60_000 });
  // The app layout loads this on the server, so it is always there.
  return data!;
};

export const useToday = () => todayIn(useMe().user.timeZone);

export function useTasks(filters: Filters) {
  const query = toQuery(filters, useToday());
  return useQuery({
    queryKey: ['tasks', query],
    queryFn: () => api<{ tasks: Task[] }>(`/tasks?${query}`).then((data) => data.tasks),
    placeholderData: keepPreviousData,
  });
}

export const useTask = (id: string) =>
  useQuery({
    queryKey: ['task', id],
    queryFn: () => api<{ task: TaskDetail }>(`/tasks/${id}`).then((data) => data.task),
  });

export const useTags = () =>
  useQuery({ queryKey: ['tags'], queryFn: () => api<{ tags: string[] }>('/tasks/tags').then((data) => data.tags) });

export const useReminders = (taskId?: string) =>
  useQuery({
    queryKey: ['reminders', taskId ?? 'all'],
    queryFn: () =>
      api<{ reminders: Reminder[] }>(`/reminders${taskId ? `?taskId=${taskId}` : ''}`).then((data) => data.reminders),
  });

export const useNotifications = () =>
  useQuery({
    queryKey: ['notifications'],
    queryFn: () => api<{ notifications: Notification[]; unread: number }>('/notifications'),
    refetchInterval: 60_000,
  });

export const useAnalytics = () => useQuery({ queryKey: ['analytics'], queryFn: () => api<Analytics>('/analytics') });

export const useFocusOverview = () => useQuery({ queryKey: ['focus'], queryFn: () => api<FocusOverview>('/focus') });

export const useTaskFocus = (id: string) =>
  useQuery({ queryKey: ['focus', id], queryFn: () => api<{ seconds: number; sessions: number }>(`/focus/tasks/${id}`) });

const DERIVED: QueryKey[] = [['tasks'], ['tags'], ['reminders'], ['notifications'], ['analytics'], ['focus']];

/** Everything on screen that depends on tasks loads again. */
export const refreshTasks = (client: QueryClient) =>
  Promise.all(DERIVED.map((queryKey) => client.invalidateQueries({ queryKey })));

/** A change to one task whose answer is the updated task. */
export function useTaskChange<Input>(id: string, request: (input: Input) => Promise<{ task: TaskDetail }>) {
  const client = useQueryClient();
  return useMutation({
    // Quick changes in a row are saved in the order they were made.
    scope: { id: `task-${id}` },
    mutationFn: request,
    onSuccess: ({ task }) => {
      client.setQueryData(['task', id], task);
      return refreshTasks(client);
    },
  });
}

interface Move {
  card: Pick<Task, 'id' | 'title' | 'status'>;
  status: Status;
  beforeId: string | null;
}
type Snapshot = [QueryKey, Task[] | undefined][];

/** Moves a card on screen at once, and puts it back if the server refuses. */
export function useMoveCard() {
  const client = useQueryClient();
  const toast = useToast();
  const mutation = useMutation({
    mutationKey: ['move'],
    // One at a time and in order, because each move depends on where the last one put things.
    scope: { id: 'move' },
    mutationFn: ({ card, status, beforeId }: Move & { snapshot: Snapshot }) =>
      api(`/tasks/${card.id}/move`, { method: 'PATCH', body: { status, beforeId } }),
    onError: (error, { card, snapshot }) => {
      for (const [key, cards] of snapshot) client.setQueryData(key, cards);
      toast({ tone: 'error', text: `${card.title} is back in ${STATUS_LABELS[card.status]}. ${messageOf(error)}` });
    },
    onSettled: (_data, error, { card }) => {
      // While other moves wait, their results are already on screen. Reload once, after the last one.
      if (!error && client.isMutating({ mutationKey: ['move'] }) > 1) return;
      return Promise.all([refreshTasks(client), client.invalidateQueries({ queryKey: ['task', card.id] })]);
    },
  });

  const { mutate } = mutation;
  return useCallback(
    (move: Move) => {
      void client.cancelQueries({ queryKey: ['tasks'] });
      const snapshot = client.getQueriesData<Task[]>({ queryKey: ['tasks'] });
      for (const [key, cards] of snapshot) {
        if (!cards) continue;
        const moved = applyMove(cards, move.card.id, move.status, move.beforeId);
        // Finishing something keeps it on the board, so it counts as changed now.
        const at = new Date().toISOString();
        client.setQueryData(
          key,
          moved.map((task) => (task.id === move.card.id && task.status !== move.card.status ? { ...task, statusChangedAt: at } : task)),
        );
      }
      mutate({ ...move, snapshot });
    },
    [client, mutate],
  );
}
