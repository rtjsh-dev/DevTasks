'use client';

import { BarChart3, Bell, CalendarDays, Columns3, Plus, Table2, Timer, User } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import { api, openFresh } from '@/lib/api';
import { cx } from '@/lib/cx';
import { useMe } from '@/lib/queries';
import { FocusClock } from '../focus/focus-clock';
import { Logo } from '../logo';
import { Menu, MenuItem, MenuLabel, MenuRadioGroup, MenuRadioItem, MenuSeparator } from '../menu';
import { PageContainer } from '../page-container';
import { useAddTask } from '../tasks/add-task';
import { useTheme, type Theme } from '../theme';
import { Button, IconButton } from '../ui';
import { NotificationBell } from './notification-bell';

const LINKS = [
  { href: '/board', label: 'Board', icon: Columns3, filtered: true },
  { href: '/table', label: 'Table', icon: Table2, filtered: true },
  { href: '/calendar', label: 'Calendar', icon: CalendarDays, filtered: true },
  { href: '/focus', label: 'Focus', icon: Timer, filtered: false },
  { href: '/reminders', label: 'Reminders', icon: Bell, filtered: false },
  { href: '/analytics', label: 'Analytics', icon: BarChart3, filtered: false },
];

function NavLinks({ bottom }: { bottom?: boolean }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const isFilteredView = LINKS.some(({ href, filtered }) => filtered && href === pathname);
  const query = params.toString();
  return LINKS.map(({ href, label, icon: Icon, filtered }) => {
    const current = pathname === href || (href !== '/board' && pathname.startsWith(`${href}/`));
    return (
      <Link
        key={href}
        // Board, table and calendar show the same list, so the filters come along.
        href={filtered && isFilteredView && query ? `${href}?${query}` : href}
        aria-current={current ? 'page' : undefined}
        className={cx(
          'flex items-center outline-offset-[-2px] hover:bg-hover',
          bottom ? 'h-16 flex-1 flex-col justify-center gap-1 border-t-2 text-xs' : 'h-16 border-y-2 border-t-transparent px-3 lg:px-4',
          current ? 'border-b-primary font-bold' : 'border-b-transparent text-muted',
          bottom && (current ? 'border-t-primary' : 'border-t-transparent'),
        )}
      >
        {bottom && <Icon size={20} aria-hidden />}
        {label}
      </Link>
    );
  });
}

function AccountMenu() {
  const { user } = useMe();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const logOut = async () => {
    await api('/auth/logout', { method: 'POST' });
    openFresh('/');
  };
  return (
    <Menu
      trigger={
        <IconButton label="Account">
          <User size={20} aria-hidden />
        </IconButton>
      }
    >
      <div className="max-w-64 px-4 py-2">
        <p className="truncate font-bold">{user.name}</p>
        {user.email && <p className="truncate text-sm text-muted">{user.email}</p>}
      </div>
      <MenuSeparator />
      <MenuItem onSelect={() => router.push('/settings')}>Settings</MenuItem>
      <MenuItem onSelect={logOut}>Log out</MenuItem>
      <MenuSeparator />
      <MenuLabel>Theme</MenuLabel>
      <MenuRadioGroup value={theme} onChange={(value) => setTheme(value as Theme)}>
        <MenuRadioItem value="system">Same as device</MenuRadioItem>
        <MenuRadioItem value="light">Light</MenuRadioItem>
        <MenuRadioItem value="dark">Dark</MenuRadioItem>
      </MenuRadioGroup>
    </Menu>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const add = useAddTask();
  return (
    <div className="flex min-h-dvh flex-col pb-16 lg:pb-0">
      <a href="#main" className="sr-only z-50 bg-primary p-4 text-on-primary focus:not-sr-only focus:absolute">
        Skip to content
      </a>
      <header>
        <PageContainer className="flex h-16 items-center gap-2 md:gap-4">
          <Link href="/board" aria-label="DevTasks board" className="mr-auto lg:mr-2">
            <Logo />
          </Link>
          <nav aria-label="Main" className="mr-auto hidden lg:flex">
            <Suspense>
              <NavLinks />
            </Suspense>
          </nav>
          <FocusClock />
          <Button size="sm" variant="primary" onClick={() => add()} className="max-sm:w-10 max-sm:px-0">
            <Plus size={20} aria-hidden />
            <span className="max-sm:sr-only">Add task</span>
          </Button>
          <div className="flex">
            <NotificationBell />
            <AccountMenu />
          </div>
        </PageContainer>
      </header>
      <main id="main" tabIndex={-1} className="flex min-w-0 flex-1 flex-col py-6 outline-none">
        {children}
      </main>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 flex border-t bg-ground lg:hidden">
        <Suspense>
          <NavLinks bottom />
        </Suspense>
      </nav>
    </div>
  );
}
