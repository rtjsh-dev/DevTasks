'use client';

import { useSearchParams } from 'next/navigation';
import { useCallback, useMemo } from 'react';
import { addDays } from './dates';

export const DAY_OPTIONS = {
  today: 'Today',
  tomorrow: 'Tomorrow',
  week: 'Next 7 days',
  past: 'Earlier days',
  none: 'No day',
} as const;

export const DUE_OPTIONS = {
  overdue: 'Overdue',
  week: 'Next 7 days',
  month: 'Next 30 days',
  none: 'No due date',
  custom: 'Between two dates',
} as const;

export const FILTER_KEYS = ['q', 'status', 'tag', 'priority', 'day', 'due', 'from', 'to', 'archived'] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];
export type Filters = Partial<Record<FilterKey, string>>;

/** Filters live in the address, so they survive a reload and carry over between the three views. */
export function useFilters() {
  const params = useSearchParams();
  const filters = useMemo(() => {
    const entries = FILTER_KEYS.map((key) => [key, params.get(key) ?? undefined] as const);
    return Object.fromEntries(entries.filter(([, value]) => value)) as Filters;
  }, [params]);

  const setFilters = useCallback((changes: Partial<Record<FilterKey, string>>) => {
    const next = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const query = next.toString();
    window.history.replaceState(null, '', query ? `?${query}` : window.location.pathname);
  }, []);

  return { filters, setFilters };
}

/** Turns the filters into the query the API understands. */
export function toQuery(filters: Filters, today: string): string {
  const query = new URLSearchParams();
  for (const key of ['q', 'status', 'tag', 'priority', 'archived'] as const) {
    if (filters[key]) query.set(key, filters[key]);
  }
  const range = (name: 'day' | 'due', from: string, to: string) => {
    if (from) query.set(`${name}From`, from);
    if (to) query.set(`${name}To`, to);
  };
  if (filters.day === 'today') range('day', today, today);
  if (filters.day === 'tomorrow') range('day', addDays(today, 1), addDays(today, 1));
  if (filters.day === 'week') range('day', today, addDays(today, 7));
  if (filters.day === 'past') range('day', '', addDays(today, -1));
  if (filters.day === 'none') query.set('noDay', 'true');

  if (filters.due === 'overdue') range('due', '', addDays(today, -1));
  if (filters.due === 'week') range('due', today, addDays(today, 7));
  if (filters.due === 'month') range('due', today, addDays(today, 30));
  if (filters.due === 'none') query.set('noDue', 'true');
  if (filters.due === 'custom') range('due', filters.from ?? '', filters.to ?? '');
  return query.toString();
}
