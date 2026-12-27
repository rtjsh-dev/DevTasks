'use client';

import { useSelectedLayoutSegment } from 'next/navigation';
import type { PointerEvent } from 'react';
import { cx } from '@/lib/cx';
import { prefersReducedMotion } from '@/lib/motion';
import { STATUS_BG, STATUS_LABELS, type Status } from '@/lib/status';

type Card = [status: Status, line: string];

const LOGIN: Card = ['doing', 'Where did we leave off?'];
/** One card for each page, drawn as a task of its own. */
const CARDS: Record<string, Card> = {
  login: LOGIN,
  signup: ['todo', 'What do you need to do first?'],
  'verify-email': ['waiting', 'One code, and your board is ready.'],
  'forgot-password': ['waiting', 'It happens. Let’s get you back in.'],
  'reset-password': ['doing', 'Pick one you will remember.'],
};

/** The card leans towards a mouse that moves over it. */
const tilt = (event: PointerEvent<HTMLDivElement>) => {
  if (event.pointerType !== 'mouse' || event.buttons || prefersReducedMotion()) return;
  const card = event.currentTarget;
  const { left, top, width, height } = card.getBoundingClientRect();
  const across = (event.clientX - left) / width - 0.5;
  const down = (event.clientY - top) / height - 0.5;
  card.style.transform = `perspective(1000px) rotateX(${down * -7}deg) rotateY(${across * 9}deg)`;
};
const settle = (event: PointerEvent<HTMLDivElement>) => {
  event.currentTarget.style.transform = '';
};

export function AuthCard() {
  const [status, line] = CARDS[useSelectedLayoutSegment() ?? ''] ?? LOGIN;
  return (
    // A new card is dealt for each page.
    <div key={line} className="deck" onPointerMove={tilt} onPointerLeave={settle}>
      <i aria-hidden className="deck-under" />
      <i aria-hidden className="deck-under" />
      <div className="deck-face">
        <p aria-hidden className="deck-tab">
          <span className={cx('size-2.5 rounded-full', STATUS_BG[status])} />
          {STATUS_LABELS[status]}
        </p>
        <p className="text-[2.5rem] leading-12 font-medium tracking-[-0.01em] text-balance">{line}</p>
      </div>
    </div>
  );
}
