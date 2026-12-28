import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { STATUS_LABELS, STATUSES, type Status } from '@/lib/status';

/*
 * Choices drawn as pills and segments. Underneath they are radio buttons, so arrow keys,
 * screen readers and form data work as usual.
 */
const FOCUS = 'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary';
/** Covers its label, so the whole shape can be pressed. */
const HIDDEN_RADIO = 'peer absolute inset-0 m-0 cursor-pointer opacity-0';

const Group = ({ legend, disabled, className, children }: { legend: string; disabled?: boolean; className?: string; children: ReactNode }) => (
  <fieldset disabled={disabled} className={cx('min-w-0', className)}>
    <legend className="mb-1">{legend}</legend>
    {children}
  </fieldset>
);

/** The chosen stage is filled and ticked, so it does not depend on colour alone. */
export function StatusPills({ value, onChange, className }: { value: Status; onChange: (status: Status) => void; className?: string }) {
  return (
    <Group legend="Status" className={className}>
      <div className="flex flex-wrap gap-2 sm:gap-1.5">
        {STATUSES.map((status) => {
          const chosen = status === value;
          return (
            <label
              key={status}
              style={{ '--stage': `var(--color-${status})` } as React.CSSProperties}
              className={cx(
                'relative flex h-10 items-center gap-2 rounded-full border px-4 sm:gap-1.5 sm:px-2.5 sm:text-sm',
                chosen ? 'border-on-stage bg-(--stage) text-on-stage' : 'border-control/50 bg-(--stage)/20 hover:bg-(--stage)/40',
                FOCUS,
              )}
            >
              <input type="radio" name="status" value={status} checked={chosen} onChange={() => onChange(status)} className={HIDDEN_RADIO} />
              <span aria-hidden className="grid size-4 place-items-center">
                {chosen ? <Check size={16} strokeWidth={3} /> : <span className="size-2.5 rounded-full bg-(--stage)" />}
              </span>
              {STATUS_LABELS[status]}
            </label>
          );
        })}
      </div>
    </Group>
  );
}

interface SegmentedProps {
  legend: string;
  name: string;
  options: readonly (readonly [value: string, label: string])[];
  /** Give `value` instead when something else can change the choice. */
  defaultValue?: string;
  value?: string;
  onChange?: (value: string) => void;
  disabled?: boolean;
  className?: string;
}

/** For a few short choices that can all be seen at once. */
export const Segmented = ({ legend, name, options, defaultValue, value: chosen, onChange, disabled, className }: SegmentedProps) => (
  <Group legend={legend} disabled={disabled} className={className}>
    <div className="grid h-12 auto-cols-fr grid-flow-col gap-1 rounded-panel border border-control bg-surface p-1">
      {options.map(([value, label]) => (
        <label
          key={value}
          className={cx(
            'relative flex items-center justify-center rounded-[5px] px-1 text-sm whitespace-nowrap',
            disabled ? 'not-has-checked:opacity-60' : 'hover:bg-hover',
            'has-checked:bg-primary/12 has-checked:font-bold has-checked:ring-1 has-checked:ring-primary',
            FOCUS,
          )}
        >
          <input
            type="radio"
            name={name}
            value={value}
            {...(chosen === undefined ? { defaultChecked: value === defaultValue } : { checked: value === chosen })}
            onChange={() => onChange?.(value)}
            className={cx(HIDDEN_RADIO, disabled && 'cursor-default')}
          />
          {label}
        </label>
      ))}
    </div>
  </Group>
);
