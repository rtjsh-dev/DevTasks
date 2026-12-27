'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, Upload } from 'lucide-react';
import { useState } from 'react';
import { api, messageOf } from '@/lib/api';
import { refreshTasks } from '@/lib/queries';
import type { ImportResult } from '@/lib/types';
import { Dialog } from '../dialog';
import { useToast } from '../toast';
import { Button, buttonClass, Notice } from '../ui';

const count = (total: number, one: string, many = `${one}s`) => `${total} ${total === 1 ? one : many}`;

export function CsvTools() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Upload size={16} aria-hidden /> Import CSV
      </Button>
      <a href="/api/tasks/export.csv" download className={buttonClass({ size: 'sm' })}>
        <Download size={16} aria-hidden /> Export CSV
      </a>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Import from CSV"
        description="The first row names the columns. Title is required. Status, day, time, due, priority, tags, notes and the other columns in an exported file also work."
      >
        <ImportForm onDone={() => setOpen(false)} />
      </Dialog>
    </>
  );
}

function ImportForm({ onDone }: { onDone: () => void }) {
  const client = useQueryClient();
  const toast = useToast();
  const [csv, setCsv] = useState('');

  const send = (body: { csv: string; dryRun: boolean }) => api<ImportResult>('/tasks/import', { method: 'POST', body });
  const check = useMutation({
    mutationFn: async (file: File) => {
      const text = await file.text();
      setCsv(text);
      return send({ csv: text, dryRun: true });
    },
  });
  const run = useMutation({
    mutationFn: () => send({ csv, dryRun: false }),
    onSuccess: ({ imported }) => {
      void refreshTasks(client);
      toast({ text: `${count(imported, 'task')} imported.` });
      onDone();
    },
  });
  const result = check.data;
  const error = check.error ?? run.error;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <label htmlFor="csv-file">CSV file</label>
        <input
          id="csv-file"
          type="file"
          accept=".csv,text/csv"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) check.mutate(file);
          }}
          className="w-full rounded-slab border border-control bg-surface p-2 file:mr-4 file:h-8 file:rounded-slab file:border-0 file:bg-primary file:px-4 file:font-bold file:text-on-primary"
        />
      </div>
      <div aria-live="polite">
        {check.isPending && <p>Checking the file…</p>}
        {result && (
          <>
            <p>
              <strong>{count(result.ready, 'new task')}</strong> to import.
              {result.duplicates > 0 && ` ${count(result.duplicates, 'row')} skipped because you already have the task.`}
            </p>
            {result.errors.length > 0 && (
              <div className="mt-2 rounded-slab border p-4">
                <p>{count(result.errors.length, 'row')} cannot be imported:</p>
                <ul className="mt-2 max-h-40 overflow-y-auto text-sm">
                  {result.errors.map(({ row, message }) => (
                    <li key={row}>
                      Row {row}: {message}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
      {error && <Notice tone="error">{messageOf(error)}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" busy={run.isPending} disabled={!result?.ready} onClick={() => run.mutate()}>
          {result?.ready ? `Import ${count(result.ready, 'task')}` : 'Import'}
        </Button>
        <Button onClick={onDone}>Cancel</Button>
      </div>
    </div>
  );
}
