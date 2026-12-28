'use client';

import { Pause, Timer } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cx } from '@/lib/cx';
import { clock, MODE_LABELS, remainingAt } from '@/lib/focus';
import { useFocusTimer } from '@/lib/focus-store';

/** The time left, in the header of every other page while a session is going. */
export function FocusClock() {
  const state = useFocusTimer();
  const pathname = usePathname();
  if (!state || state.timer.status === 'idle' || pathname === '/focus') return null;
  const { timer, now } = state;
  const left = clock(remainingAt(timer, now));
  const paused = timer.status === 'paused';
  const Icon = paused ? Pause : Timer;
  return (
    <Link
      href="/focus"
      aria-label={`${MODE_LABELS[timer.mode]}${paused ? ' paused' : ''}, ${left} left`}
      className={cx(
        'flex h-10 items-center gap-1.5 rounded-slab border px-2 font-bold tabular-nums max-[359px]:hidden sm:px-2.5',
        paused ? 'border-control bg-surface' : cx('border-transparent text-on-stage', timer.mode === 'focus' ? 'bg-doing' : 'bg-waiting'),
      )}
    >
      {/* Left out where the header is tight. */}
      <Icon size={16} aria-hidden className="max-sm:hidden lg:max-xl:hidden" />
      {left}
    </Link>
  );
}
