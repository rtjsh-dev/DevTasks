import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from './logo';
import { PageContainer } from './page-container';
import { ThemeButton } from './theme';

export const PublicHeader = ({ children }: { children?: ReactNode }) => (
  <header>
    <PageContainer className="flex h-16 items-center gap-2 md:h-20">
      <Link href="/" aria-label="DevTasks start page" className="mr-auto">
        <Logo />
      </Link>
      <ThemeButton />
      {children}
    </PageContainer>
  </header>
);
