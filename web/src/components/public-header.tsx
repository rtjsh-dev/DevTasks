import Link from 'next/link';
import type { ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { Logo } from './logo';
import { ThemeButton } from './theme';

export const PublicHeader = ({ children, className }: { children?: ReactNode; className?: string }) => (
  <header className={cx('flex h-16 items-center gap-2 px-4 md:h-20 md:px-8', className)}>
    <Link href="/" aria-label="DevTasks start page" className="mr-auto">
      <Logo />
    </Link>
    <ThemeButton />
    {children}
  </header>
);
