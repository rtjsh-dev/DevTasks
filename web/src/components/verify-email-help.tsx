'use client';

import { useState } from 'react';
import { api, messageOf, openFresh } from '@/lib/api';
import { Button, Notice } from './ui';

/** For when the code does not arrive, or went to the wrong address. */
export function VerifyEmailHelp() {
  const [busy, setBusy] = useState<'resend' | 'leave' | null>(null);
  const [result, setResult] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const run = async (action: 'resend' | 'leave') => {
    setBusy(action);
    setResult(null);
    try {
      if (action === 'leave') {
        await api('/auth/logout', { method: 'POST' });
        openFresh('/signup');
        return;
      }
      const { message } = await api<{ message: string }>('/auth/verify-email/resend', { method: 'POST' });
      setResult({ tone: 'success', text: message });
    } catch (error) {
      setResult({ tone: 'error', text: messageOf(error) });
    }
    setBusy(null);
  };

  return (
    <div className="mt-8 flex flex-col gap-4 border-t pt-8">
      <p>No email? Look in your spam folder, or send a new code.</p>
      <div className="flex flex-wrap gap-2">
        <Button busy={busy === 'resend'} onClick={() => run('resend')}>
          Send a new code
        </Button>
        <Button busy={busy === 'leave'} onClick={() => run('leave')}>
          Use another email
        </Button>
      </div>
      {result && <Notice tone={result.tone}>{result.text}</Notice>}
    </div>
  );
}
