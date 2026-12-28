'use client';

import { Timer } from 'lucide-react';
import { useRouter } from 'next/navigation';
import type { FocusTask } from '@/lib/focus';
import { focusTimer, useFocusTimer } from '@/lib/focus-store';
import { useToast } from '../toast';
import { Button } from '../ui';

/** Opens the timer with this task chosen. A session that is going on another task keeps that task. */
export function FocusButton({ id, title }: FocusTask) {
  const router = useRouter();
  const toast = useToast();
  const timer = useFocusTimer()?.timer;
  const open = () => {
    if (!timer) return;
    if (timer.status === 'idle' || !timer.task) focusTimer.chooseTask({ id, title });
    else if (timer.task.id !== id) toast({ tone: 'error', text: `You are still in a session on ${timer.task.title}. Finish or reset it first.` });
    router.push('/focus');
  };
  return (
    <Button size="sm" onClick={open}>
      <Timer size={16} aria-hidden /> Focus
    </Button>
  );
}
