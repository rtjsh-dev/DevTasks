import Link from 'next/link';
import type { ReactNode } from 'react';
import { AuthCard } from '@/components/auth-card';
import { Logo } from '@/components/logo';
import { ThemeButton } from '@/components/theme';

/* A card to one side and the form to the other, as in Interview Master. Small screens keep only the form. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth grid min-h-dvh [--corner:10px] max-lg:grid-rows-[auto_1fr] lg:grid-cols-2">
      <aside className="flex flex-col overflow-clip bg-(--panel) px-4 py-3 md:px-8 lg:px-[clamp(2rem,5vw,4.5rem)] lg:pt-6 lg:pb-18">
        <div className="flex items-center justify-between">
          <Link href="/" aria-label="DevTasks start page">
            <Logo />
          </Link>
          <ThemeButton />
        </div>
        <div className="m-auto w-full max-w-130 py-12 max-lg:hidden">
          <AuthCard />
        </div>
      </aside>
      <main className="flex flex-col px-4 py-8 md:px-8 lg:justify-center lg:py-12">
        <div className="mx-auto w-full max-w-110">{children}</div>
      </main>
    </div>
  );
}
