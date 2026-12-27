import { expect, test } from 'vitest';
import { applyMove, columnsOf, dragInto } from '@/lib/board';
import type { Status } from '@/lib/status';

const card = (id: string, status: Status, position: number) => ({ id, status, position });
const cards = [card('a', 'todo', 0), card('b', 'todo', 1024), card('c', 'todo', 2048), card('d', 'doing', 0)];

test('columns list cards by position', () => {
  const columns = columnsOf([...cards].reverse());
  expect(columns.todo).toEqual(['a', 'b', 'c']);
  expect(columns.doing).toEqual(['d']);
  expect(columns.done).toEqual([]);
});

test('a card lands directly before the given one, or last', () => {
  expect(columnsOf(applyMove(cards, 'c', 'todo', 'b')).todo).toEqual(['a', 'c', 'b']);
  expect(columnsOf(applyMove(cards, 'c', 'todo', 'a')).todo).toEqual(['c', 'a', 'b']);
  expect(columnsOf(applyMove(cards, 'a', 'todo', null)).todo).toEqual(['b', 'c', 'a']);
  const between = columnsOf(applyMove(cards, 'a', 'doing', 'd'));
  expect(between.doing).toEqual(['a', 'd']);
  expect(between.todo).toEqual(['b', 'c']);
  expect(columnsOf(applyMove(cards, 'a', 'done', null)).done).toEqual(['a']);
});

test('moving changes nothing else and leaves the original list alone', () => {
  const before = structuredClone(cards);
  applyMove(cards, 'a', 'dropped', null);
  expect(cards).toEqual(before);
  expect(applyMove(cards, 'missing', 'todo', null)).toBe(cards);
});

test('dragging over another column shows the card there', () => {
  const columns = dragInto(columnsOf(cards), 'b', 'doing', 0);
  expect(columns.doing).toEqual(['b', 'd']);
  expect(columns.todo).toEqual(['a', 'c']);
});
