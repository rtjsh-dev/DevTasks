import type { Metadata, Viewport } from 'next';
import { Sofia_Sans } from 'next/font/google';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import './globals.css';

const sofiaSans = Sofia_Sans({ subsets: ['latin', 'latin-ext'], variable: '--font-sofia-sans' });

export const metadata: Metadata = {
  title: { default: 'DevTasks: your day on one board', template: '%s | DevTasks' },
  description: 'Keep what you have to do on one board, get reminded before it is due, and see what you got through.',
};

const COLORS = { light: '#f6f7fa', dark: '#262a33' };

/** Dark, unless something else was chosen. Choices from before dark was the default are in a cookie named "theme", and no longer count. */
async function savedTheme() {
  const theme = (await cookies()).get('devtasks_theme')?.value;
  return theme === 'light' || theme === 'system' ? theme : 'dark';
}

export async function generateViewport(): Promise<Viewport> {
  const theme = await savedTheme();
  if (theme !== 'system') return { themeColor: COLORS[theme] };
  return {
    themeColor: [
      { media: '(prefers-color-scheme: light)', color: COLORS.light },
      { media: '(prefers-color-scheme: dark)', color: COLORS.dark },
    ],
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={sofiaSans.variable} data-theme={await savedTheme()} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
