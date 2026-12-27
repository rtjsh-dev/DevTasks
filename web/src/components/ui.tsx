import { LoaderCircle } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { STATUS_BG, STATUS_LABELS, type Status } from '@/lib/status';

const BUTTON = 'inline-flex items-center justify-center gap-2 rounded-slab border font-bold whitespace-nowrap disabled:opacity-60';
const BUTTON_VARIANTS = {
  primary: 'border-primary bg-primary text-on-primary hover:bg-primary/85',
  secondary: 'border-control/50 bg-transparent text-ink hover:bg-hover',
  danger: 'border-danger bg-danger text-on-stage hover:bg-danger/85',
};
const BUTTON_SIZES = { md: 'h-12 px-6', sm: 'h-10 px-4' };

interface ButtonLook {
  variant?: keyof typeof BUTTON_VARIANTS;
  size?: keyof typeof BUTTON_SIZES;
}

/** Button classes, for links that look like buttons. */
export const buttonClass = ({ variant = 'secondary', size = 'md' }: ButtonLook = {}, extra?: string) =>
  cx(BUTTON, BUTTON_VARIANTS[variant], BUTTON_SIZES[size], extra);

export function Button({ variant, size, busy, className, children, ...props }: ButtonLook & { busy?: boolean } & ComponentProps<'button'>) {
  return (
    <button type="button" {...props} disabled={props.disabled || busy} aria-busy={busy} className={buttonClass({ variant, size }, className)}>
      {busy && <LoaderCircle size={16} className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function IconButton({ label, className, ...props }: { label: string } & ComponentProps<'button'>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={cx('inline-flex size-10 shrink-0 items-center justify-center rounded-slab hover:bg-hover disabled:opacity-60', className)}
    />
  );
}

export const controlClass = 'h-12 w-full rounded-slab border border-control bg-surface px-3 text-ink aria-invalid:border-2 aria-invalid:border-danger';

interface FieldProps {
  label: string;
  /** Used for the control's id and name, and to tie the hint and error to it. */
  name: string;
  hint?: ReactNode;
  error?: string;
  optional?: boolean;
  className?: string;
}

export const describedBy = (name: string, hint: unknown, error: unknown) =>
  cx(Boolean(hint) && `${name}-hint`, Boolean(error) && `${name}-error`) || undefined;

export function Field({ label, name, hint, error, optional, className, children }: FieldProps & { children: ReactNode }) {
  return (
    <div className={cx('flex flex-col gap-1', className)}>
      <label htmlFor={name}>
        {label}
        {optional && <span className="text-muted"> (optional)</span>}
      </label>
      {children}
      {hint && (
        <p id={`${name}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      )}
      {error && <FieldError id={`${name}-error`}>{error}</FieldError>}
    </div>
  );
}

const FieldError = ({ id, children }: { id: string; children: ReactNode }) => (
  <p id={id} className="rounded-slab bg-danger px-2 py-1 text-sm text-on-stage">
    {children}
  </p>
);

export type Control<Tag extends 'input' | 'select' | 'textarea'> = FieldProps & Omit<ComponentProps<Tag>, keyof FieldProps>;

export function TextField({ label, name, hint, error, optional, className, ...props }: Control<'input'>) {
  return (
    <Field {...{ label, name, hint, error, optional, className }}>
      <input id={name} name={name} {...props} aria-invalid={Boolean(error)} aria-describedby={describedBy(name, hint, error)} className={controlClass} />
    </Field>
  );
}

export function SelectField({ label, name, hint, error, optional, className, ...props }: Control<'select'>) {
  return (
    <Field {...{ label, name, hint, error, optional, className }}>
      <select id={name} name={name} {...props} aria-invalid={Boolean(error)} aria-describedby={describedBy(name, hint, error)} className={cx(controlClass, 'text-ellipsis')} />
    </Field>
  );
}

export function TextAreaField({ label, name, hint, error, optional, className, rows = 4, ...props }: Control<'textarea'>) {
  return (
    <Field {...{ label, name, hint, error, optional, className }}>
      <textarea
        id={name}
        name={name}
        rows={rows}
        {...props}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(name, hint, error)}
        className={cx(controlClass, 'h-auto py-2')}
      />
    </Field>
  );
}

export function Checkbox({ children, className, ...props }: ComponentProps<'input'>) {
  return (
    <label className={cx('flex min-h-10 cursor-pointer items-center gap-3 py-2', className)}>
      <input type="checkbox" {...props} className="size-5 shrink-0 cursor-pointer" />
      <span className="min-w-0">{children}</span>
    </label>
  );
}

export const StatusChip = ({ status, className }: { status: Status; className?: string }) => (
  <span className={cx('inline-flex h-7 items-center rounded-slab px-3 text-sm font-bold text-on-stage', STATUS_BG[status], className)}>
    {STATUS_LABELS[status]}
  </span>
);

const NOTICE_TONES = { error: 'bg-danger', success: 'bg-success', warning: 'bg-warning' };

export const Notice = ({ tone, children, className }: { tone: keyof typeof NOTICE_TONES; children: ReactNode; className?: string }) => (
  <div role={tone === 'error' ? 'alert' : 'status'} className={cx('rounded-slab p-4 text-on-stage', NOTICE_TONES[tone], className)}>
    {children}
  </div>
);

export const Skeleton = ({ className }: { className?: string }) => (
  <div aria-hidden className={cx('animate-pulse rounded-slab bg-hover', className)} />
);

export function Loading({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="status" aria-label={label}>
      {children}
    </div>
  );
}

/** Says what is missing and offers the next step. */
export function Empty({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-panel bg-surface p-6 sm:p-8">
      <div>
        <h2 className="text-xl leading-8">{title}</h2>
        <p className="max-w-prose text-muted">{children}</p>
      </div>
      {action}
    </div>
  );
}

export function LoadError({ what, message, onRetry }: { what: string; message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-4 rounded-panel bg-surface p-6 sm:p-8">
      <div>
        <h2 className="text-xl leading-8">Could not load {what}</h2>
        <p className="max-w-prose text-muted">{message}</p>
      </div>
      <Button onClick={onRetry}>Try again</Button>
    </div>
  );
}

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <h1 className="text-[2rem] leading-10">{title}</h1>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export const Panel = ({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={cx('rounded-panel bg-surface p-4 sm:p-6', className)}>
    <div className={cx('mb-4 flex flex-wrap items-center justify-between gap-2', Boolean(action) && 'min-h-10')}>
      <h2 className="text-xl leading-8">{title}</h2>
      {action}
    </div>
    {children}
  </section>
);
