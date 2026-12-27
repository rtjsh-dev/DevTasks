import { parse } from 'csv-parse/sync';
import { stringify } from 'csv-stringify/sync';
import { DateTime } from 'luxon';
import { z } from 'zod';
import { STATUSES, type Status } from '../lib/constants.js';
import { todayIn } from '../lib/dates.js';
import { HttpError } from '../lib/errors.js';
import type { TaskDoc } from '../models/task.js';
import { createTaskBody } from '../schemas.js';
import { doneAt } from './analytics.js';

const COLUMNS = ['title', 'status', 'day', 'time', 'due', 'priority', 'tags', 'notes', 'place', 'done_on', 'status_changed_on'] as const;
type Column = (typeof COLUMNS)[number];

const ALIASES: Record<string, Column> = {
  task: 'title',
  name: 'title',
  stage: 'status',
  date: 'day',
  start_time: 'time',
  deadline: 'due',
  due_date: 'due',
  location: 'place',
};
const MAX_ROWS = 1000;

/** Spreadsheets run cells that start with these characters as formulas, so exports add a quote in front. */
const RISKY = /^[=+\-@\t\r]/;
const guard = (value: string) => (RISKY.test(value) ? `'${value}` : value);
const unguard = (value: string) => (value.startsWith("'") && RISKY.test(value.slice(1)) ? value.slice(1) : value);

export function toCsv(tasks: TaskDoc[], zone: string) {
  const rows = tasks.map((task) => {
    const finished = doneAt(task);
    const row: Record<Column, string> = {
      title: task.title,
      status: task.status,
      day: task.day ?? '',
      time: task.time,
      due: task.due ?? '',
      priority: task.priority,
      tags: task.tags.join('; '),
      notes: task.notes,
      place: task.place,
      done_on: finished ? todayIn(zone, finished) : '',
      status_changed_on: todayIn(zone, task.statusChangedAt),
    };
    return COLUMNS.map((column) => guard(row[column]));
  });
  // The byte order mark makes Excel read accented letters correctly.
  return `\uFEFF${stringify([COLUMNS as unknown as string[], ...rows])}`;
}

export type ImportRow = z.output<typeof createTaskBody> & { history: { from: Status | null; to: Status; at: Date }[] };

export function fromCsv(csv: string, zone: string, now = new Date()) {
  let records: Record<string, string>[];
  try {
    records = parse(csv, {
      bom: true,
      trim: true,
      skip_empty_lines: true,
      relax_column_count: true,
      columns: (header: string[]) =>
        header.map((name) => {
          const key = name.trim().toLowerCase().replace(/[^a-z]+/g, '_');
          return ALIASES[key] ?? key;
        }),
    });
  } catch {
    throw new HttpError(400, 'invalid_csv', 'This file could not be read as CSV. Export it again as "CSV (comma separated)".');
  }
  const first = records[0];
  if (!first) throw new HttpError(400, 'invalid_csv', 'This file has no rows under the header.');
  if (!('title' in first)) {
    throw new HttpError(400, 'invalid_csv', 'The first row must name the columns, with at least "title".');
  }
  if (records.length > MAX_ROWS) {
    throw new HttpError(400, 'too_many_rows', `Import ${MAX_ROWS.toLocaleString('en')} rows or fewer at a time.`);
  }

  const rows: ImportRow[] = [];
  const errors: { row: number; message: string }[] = [];
  records.forEach((record, index) => {
    const row = index + 2; // Row 1 is the header.
    const cell = (column: Column) => unguard(record[column] ?? '');
    const lower = (column: Column) => cell(column).toLowerCase();
    const parsed = createTaskBody.safeParse({
      title: cell('title'),
      // "To do" and "todo" are the same.
      status: lower('status').replace(/[^a-z]/g, '') || 'todo',
      day: cell('day') || null,
      // Spreadsheets often drop the leading zero.
      time: cell('time').replace(/^(\d):/, '0$1:'),
      due: cell('due') || null,
      priority: lower('priority') || 'medium',
      tags: cell('tags').split(/[;,]/),
      notes: cell('notes'),
      place: cell('place'),
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0]!;
      const field = String(issue.path[0] ?? 'row');
      const message = field === 'status' ? `Use one of: ${STATUSES.join(', ')}.` : issue.message;
      errors.push({ row, message: `${field}: ${message}` });
      return;
    }
    if (parsed.data.time && !parsed.data.day) {
      errors.push({ row, message: 'time: Add a day for this time.' });
      return;
    }

    const at = (column: Column) => {
      const date = DateTime.fromISO(cell(column), { zone }).set({ hour: 12 });
      return cell(column) && date.isValid ? new Date(Math.min(date.toMillis(), now.getTime())) : null;
    };
    const { status } = parsed.data;
    const changedAt = (status === 'done' ? at('done_on') : null) ?? at('status_changed_on') ?? now;
    rows.push({ ...parsed.data, history: [{ from: null, to: status, at: changedAt }] });
  });
  return { rows, errors };
}
