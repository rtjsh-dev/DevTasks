import { expect, test } from 'vitest';
import { dayName, dueLabel, fromLocalInput, monthGrid, relativeDay, toLocalInput } from '@/lib/dates';
import { toQuery } from '@/lib/filters';

const TODAY = '2026-12-26';

test('due dates read naturally and stand out only while something is due', () => {
  expect(dueLabel('2026-12-26', 'todo', TODAY)).toEqual({ text: 'Due today', tone: 'soon' });
  expect(dueLabel('2026-12-27', 'waiting', TODAY)).toEqual({ text: 'Due tomorrow', tone: 'soon' });
  expect(dueLabel('2026-12-31', 'todo', TODAY)).toEqual({ text: 'Due 31 Dec', tone: 'plain' });
  expect(dueLabel('2027-01-02', 'todo', TODAY)).toEqual({ text: 'Due 2 Jan 2027', tone: 'plain' });
  expect(dueLabel('2026-12-20', 'doing', TODAY)).toEqual({ text: 'Overdue since 20 Dec', tone: 'late' });
  expect(dueLabel('2026-12-20', 'done', TODAY)).toEqual({ text: 'Due 20 Dec', tone: 'plain' });
});

test('planned days are named', () => {
  expect(dayName('2026-12-26', TODAY)).toBe('Today');
  expect(dayName('2026-12-27', TODAY)).toBe('Tomorrow');
  expect(dayName('2026-12-25', TODAY)).toBe('Yesterday');
  expect(dayName('2026-12-30', TODAY)).toBe('Wed 30 Dec');
  expect(dayName('2027-01-02', TODAY)).toBe('2 Jan 2027');
});

test('form times are read in the user’s zone, not the browser’s', () => {
  expect(fromLocalInput('2026-07-01T09:30', 'Asia/Kathmandu')).toBe('2026-07-01T03:45:00.000Z');
  expect(toLocalInput('2026-07-01T03:45:00.000Z', 'Asia/Kathmandu')).toBe('2026-07-01T09:30');
  expect(fromLocalInput('', 'UTC')).toBe('');
});

test('a month is shown as full weeks from Monday', () => {
  const december = monthGrid('2026-12');
  expect(december).toHaveLength(5);
  expect(december[0]![0]).toBe('2026-11-30');
  expect(december.at(-1)!.at(-1)).toBe('2027-01-03');
  expect(monthGrid('2027-02')).toHaveLength(4);
  expect(monthGrid('2026-08')).toHaveLength(6);
});

test('relative days', () => {
  expect(relativeDay('2026-12-25', TODAY)).toBe('yesterday');
  expect(relativeDay('2027-01-05', TODAY)).toBe('in 10 days');
});

test('filters become API queries', () => {
  expect(toQuery({ q: 'a b', due: 'overdue' }, TODAY)).toBe('q=a+b&dueTo=2026-12-25');
  expect(toQuery({ due: 'week', status: 'todo' }, TODAY)).toBe('status=todo&dueFrom=2026-12-26&dueTo=2027-01-02');
  expect(toQuery({ day: 'today' }, TODAY)).toBe('dayFrom=2026-12-26&dayTo=2026-12-26');
  expect(toQuery({ day: 'none', due: 'none' }, TODAY)).toBe('noDay=true&noDue=true');
});
