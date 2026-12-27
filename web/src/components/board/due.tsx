import { Flag } from 'lucide-react';
import { dayName, dueLabel } from '@/lib/dates';
import { cx } from '@/lib/cx';
import { PRIORITY_LABELS, type Status } from '@/lib/status';
import type { Priority } from '@/lib/types';

/** The planned day, with the start time if there is one. */
export const When = ({ day, time, today }: { day: string; time: string; today: string }) => (
  <span className="whitespace-nowrap">
    {dayName(day, today)}
    {time && ` ${time}`}
  </span>
);

/** The due date in words: red when it is missed, amber when it is at most two days away. */
export function Due({ due, status, today, icon }: { due: string; status: Status; today: string; /** For places without a heading that says what it is. */ icon?: boolean }) {
  const { text, tone } = dueLabel(due, status, today);
  return (
    <span
      title={icon ? 'The last day it can be done' : undefined}
      className={cx(
        'whitespace-nowrap',
        icon && 'inline-flex items-center gap-1.5',
        tone !== 'plain' && 'rounded-slab px-1.5 py-0.5 font-bold',
        tone === 'late' && 'bg-late-tint text-late',
        tone === 'soon' && 'bg-soon-tint text-soon',
      )}
    >
      {icon && <Flag size={14} aria-hidden className={cx('shrink-0', tone === 'plain' && 'text-muted')} />}
      {text}
    </span>
  );
}

export const HighTag = () => (
  <span className="rounded-slab border border-control/60 px-1.5 text-xs leading-5 font-bold whitespace-nowrap">
    High<span className="sr-only"> priority</span>
  </span>
);

/** For places that always name the priority. Only High stands out. */
export const PriorityText = ({ priority }: { priority: Priority }) =>
  priority === 'high' ? <HighTag /> : <span className="text-muted">{PRIORITY_LABELS[priority]}</span>;
