'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import { api, ApiError, messageOf, openFresh } from '@/lib/api';
import { Button, Notice } from './ui';

interface AuthFormProps {
  path: string;
  submit: string;
  /** Values sent along with the fields. */
  extra?: () => Record<string, string>;
  /** Where to go afterwards. Leave out to show the server's answer instead. */
  next?: string;
  children: (errors: Record<string, string>) => ReactNode;
}

export function AuthForm({ path, submit, extra, next, children }: AuthFormProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [message, setMessage] = useState('');
  const fields = error instanceof ApiError ? error.fields : {};

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const body = { ...Object.fromEntries(new FormData(event.currentTarget)), ...extra?.() };
    setBusy(true);
    setError(null);
    try {
      const answer = await api<{ message?: string }>(path, { method: 'POST', body });
      if (next) {
        openFresh(next);
        return;
      }
      setMessage(answer.message ?? '');
    } catch (failure) {
      setError(failure);
    }
    setBusy(false);
  };

  if (message) return <Notice tone="success">{message}</Notice>;
  return (
    <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
      {children(fields)}
      {Boolean(error) && !Object.keys(fields).length && <Notice tone="error">{messageOf(error)}</Notice>}
      <Button type="submit" variant="primary" busy={busy} className="mt-2">
        {submit}
      </Button>
    </form>
  );
}
