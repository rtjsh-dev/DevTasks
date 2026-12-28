'use client';

import { useQueryClient } from '@tanstack/react-query';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { clock, MODE_LABELS, remainingAt } from '@/lib/focus';
import { isTimerKey, loadTimer, sendWaiting, setUpFocus, tick, useFocusTimer } from '@/lib/focus-store';
import { useMe } from '@/lib/queries';
import { useToast } from '../toast';

/** Calls `tick` four times a second until the returned function is called. */
function startTicking() {
  let interval: number | undefined;
  let worker: Worker | undefined;
  const fallBack = () => {
    interval ??= window.setInterval(tick, 250);
  };
  try {
    worker = new Worker(new URL('../../lib/tick.worker.ts', import.meta.url));
    worker.onmessage = tick;
    worker.onerror = fallBack;
  } catch {
    fallBack();
  }
  return () => {
    worker?.terminate();
    clearInterval(interval);
  };
}

/** Keeps the timer going on every page, and shows the time left in the title of the tab. */
export function FocusRuntime() {
  const { user } = useMe();
  const client = useQueryClient();
  const toast = useToast();
  const pathname = usePathname();
  const state = useFocusTimer();
  const { id: userId, timer: settings } = user;

  useEffect(() => {
    setUpFocus({
      userId,
      settings,
      onEnd: (ended, next) => toast({ text: `${MODE_LABELS[ended]} finished. ${MODE_LABELS[next]} ${settings.autoStart ? 'has started' : 'is next'}.` }),
      onSaved: () => void client.invalidateQueries({ queryKey: ['focus'] }),
      onUnsaved: () => toast({ tone: 'error', text: 'Your focus time could not be saved yet. It is kept on this device and sent later.' }),
    });
  }, [userId, settings, client, toast]);

  useEffect(() => {
    const onStorage = ({ key }: StorageEvent) => {
      if (isTimerKey(key)) loadTimer();
    };
    const onOnline = () => void sendWaiting();
    window.addEventListener('storage', onStorage);
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);

  const running = state?.timer.status === 'running';
  useEffect(() => (running ? startTicking() : undefined), [running]);

  const left = running ? clock(remainingAt(state.timer, state.now)) : null;
  useEffect(() => {
    const title = document.title.replace(/^\(\d+:\d\d\) /, '');
    document.title = left ? `(${left}) ${title}` : title;
  }, [left, pathname]);

  return null;
}
