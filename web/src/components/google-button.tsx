'use client';

import { openFresh } from '@/lib/api';
import { deviceTimeZone } from '@/lib/dates';
import { Notice } from './ui';

const PROBLEMS: Record<string, string> = {
  cancelled: 'Google sign-in was cancelled. You can try again or use your email.',
  unverified: 'Google has not confirmed that email address yet. Confirm it with Google, or use your email and a password here.',
  email_taken: 'An account with that email already exists. Log in with your email and password.',
  busy: 'Too many attempts. Wait 15 minutes and try again.',
  failed: 'Google sign-in did not work. Try again, or use your email.',
};

/** Colours, wording and logo follow Google's branding rules, so they are not from the theme. */
export const GoogleProblem = ({ problem }: { problem: string }) => (
  <Notice tone="error" className="mb-6">
    {PROBLEMS[problem] ?? PROBLEMS.failed}
  </Notice>
);

export function GoogleSignIn() {
  return (
    <div className="mt-6 flex flex-col gap-6">
      <div className="flex items-center gap-4 text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">or</div>
      <button
        type="button"
        onClick={() => openFresh(`/api/auth/google?timeZone=${encodeURIComponent(deviceTimeZone())}`)}
        className="inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-slab border border-[light-dark(#747775,#8E918F)] bg-[light-dark(#FFFFFF,#131314)] px-3 font-medium text-[light-dark(#1F1F1F,#E3E3E3)] hover:bg-[light-dark(#F7F8F8,#1E1F20)]"
      >
        <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden>
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
        </svg>
        Continue with Google
      </button>
    </div>
  );
}
