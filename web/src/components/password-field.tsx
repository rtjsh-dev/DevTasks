'use client';

import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { cx } from '@/lib/cx';
import { controlClass, describedBy, Field, type Control } from './ui';

/** A password that can be shown, to check what was typed. */
export function PasswordField({ label, name, hint, error, ...props }: Control<'input'>) {
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  return (
    <Field {...{ label, name, hint, error }}>
      <div className="relative">
        <input
          id={name}
          name={name}
          {...props}
          type={shown ? 'text' : 'password'}
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy(name, hint, error)}
          className={cx(controlClass, 'pr-14')}
        />
        <button
          type="button"
          onClick={() => setShown(!shown)}
          aria-label={shown ? 'Hide password' : 'Show password'}
          className="absolute inset-y-0 right-0 grid w-13 place-items-center rounded-slab text-muted hover:text-ink"
        >
          <Icon size={20} aria-hidden />
        </button>
      </div>
    </Field>
  );
}
