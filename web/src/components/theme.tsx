'use client';

import { SunMoon } from 'lucide-react';
import { useCallback, useSyncExternalStore } from 'react';
import { IconButton } from './ui';

export type Theme = 'system' | 'light' | 'dark';

const YEAR = 31_536_000;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const current = (): Theme => (document.documentElement.dataset.theme as Theme | undefined) ?? 'dark';

/** The choice is kept in a cookie, so the server can send the right colours with the first paint. */
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, current, () => 'dark' as Theme);
  const setTheme = useCallback((next: Theme) => {
    document.documentElement.dataset.theme = next;
    document.cookie = `devtasks_theme=${next}; path=/; max-age=${YEAR}; samesite=lax`;
    listeners.forEach((listener) => listener());
  }, []);
  return { theme, setTheme };
}

export function ThemeButton() {
  const { theme, setTheme } = useTheme();
  const toggle = () => {
    const systemIsDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const isDark = theme === 'dark' || (theme === 'system' && systemIsDark);
    setTheme(isDark ? 'light' : 'dark');
  };
  return (
    <IconButton label="Switch between light and dark" onClick={toggle}>
      <SunMoon size={20} aria-hidden />
    </IconButton>
  );
}
