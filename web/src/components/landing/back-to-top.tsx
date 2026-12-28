'use client';

import { ArrowUp } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { cx } from '@/lib/cx';
import { prefersReducedMotion } from '@/lib/motion';

const subscribe = (listener: () => void) => {
  window.addEventListener('scroll', listener, { passive: true });
  window.addEventListener('resize', listener);
  return () => {
    window.removeEventListener('scroll', listener);
    window.removeEventListener('resize', listener);
  };
};
const isFarDown = () => window.scrollY > window.innerHeight;

const toTop = () => {
  // The button hides at the top, so the focus moves along to the start of the page.
  document.querySelector<HTMLElement>('header a')?.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
};

/** Shows after one window of scrolling. Goes right before the footer: it stays in the corner, and stops there. */
export function BackToTop() {
  const shown = useSyncExternalStore(subscribe, isFarDown, () => false);
  return (
    <div className="sticky bottom-0 z-20 h-0">
      <button
        type="button"
        onClick={toTop}
        aria-label="Back to top"
        title="Back to top"
        className={cx(
          'absolute right-4 bottom-4 grid size-12 place-items-center rounded-full border bg-surface text-ink shadow-float transition-[opacity,visibility] duration-200 md:right-8 md:bottom-6',
          !shown && 'invisible opacity-0',
        )}
      >
        <ArrowUp size={20} aria-hidden />
      </button>
    </div>
  );
}
