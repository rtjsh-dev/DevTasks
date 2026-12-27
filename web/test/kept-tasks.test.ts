import { expect, test } from 'vitest';
import { MAX_KEPT, parseKept } from '../src/lib/kept-tasks';

const task = { id: 'own-1', title: 'Pay the rent', status: 'todo', position: -1024, day: null, time: '', due: null };

test('tasks from the start page are read back, and anything broken is left out', () => {
  expect(parseKept(JSON.stringify([task]))).toEqual([task]);
  expect(parseKept(JSON.stringify([task, null, { ...task, status: 'saved' }, { ...task, title: '' }, { ...task, position: 'top' }]))).toEqual([task]);
  for (const text of [null, '', 'not json', '{}', 'null']) expect(parseKept(text)).toEqual([]);
  expect(parseKept(JSON.stringify(Array(MAX_KEPT + 5).fill(task)))).toHaveLength(MAX_KEPT);
});
