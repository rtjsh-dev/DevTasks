'use client';

import Link from 'next/link';
import { deviceTimeZone } from '@/lib/dates';
import { AuthForm } from './auth-form';
import { GoogleSignIn } from './google-button';
import { KeptTasksNote } from './landing/kept-tasks';
import { PasswordField } from './password-field';
import { TextField } from './ui';

const PASSWORD_HINT = 'At least 10 characters. A few random words work well.';

export const LoginForm = () => (
  <AuthForm path="/auth/login" submit="Log in" next="/board">
    {(errors) => (
      <>
        <TextField label="Email" name="email" type="email" required autoComplete="email" error={errors.email} />
        <PasswordField label="Password" name="password" required autoComplete="current-password" error={errors.password} />
        <Link href="/forgot-password" className="-mt-2 self-end underline">
          Forgot your password?
        </Link>
      </>
    )}
  </AuthForm>
);

export function SignupForm({ google }: { google: boolean }) {
  return (
    <>
      <KeptTasksNote />
      <AuthForm path="/auth/signup" submit="Create account" next="/verify-email" extra={() => ({ timeZone: deviceTimeZone() })}>
        {(errors) => (
          <>
            <TextField label="Your name" name="name" required maxLength={80} autoComplete="name" error={errors.name} />
            <TextField label="Email" name="email" type="email" required autoComplete="email" error={errors.email} />
            <PasswordField label="Password" name="password" required minLength={10} autoComplete="new-password" hint={PASSWORD_HINT} error={errors.password} />
          </>
        )}
      </AuthForm>
      {google && <GoogleSignIn />}
    </>
  );
}

export const VerifyEmailForm = () => (
  <AuthForm path="/auth/verify-email" submit="Confirm email" next="/board">
    {(errors) => (
      <TextField label="6-digit code" name="code" required autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={20} error={errors.code} />
    )}
  </AuthForm>
);

export const ForgotPasswordForm = () => (
  <AuthForm path="/auth/forgot-password" submit="Send reset link">
    {(errors) => <TextField label="Email" name="email" type="email" required autoComplete="email" error={errors.email} />}
  </AuthForm>
);

export const ResetPasswordForm = ({ token }: { token: string }) => (
  <AuthForm path="/auth/reset-password" submit="Save new password" next="/board" extra={() => ({ token })}>
    {(errors) => (
      <PasswordField label="New password" name="password" required minLength={10} autoComplete="new-password" hint={PASSWORD_HINT} error={errors.password} />
    )}
  </AuthForm>
);
