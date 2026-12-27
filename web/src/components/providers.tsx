'use client';

import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { ApiError, openFresh } from '@/lib/api';
import type { Me } from '@/lib/types';
import { ToastProvider } from './toast';

/** Data and messages. `me` is null on pages that are also open without an account. */
export function AppProviders({ me, children }: { me: Me | null; children: ReactNode }) {
  const [client] = useState(() => {
    const queryClient = new QueryClient({
      queryCache: new QueryCache({
        onError: (error) => {
          // The session ended, for example because it was closed on another device.
          if (error instanceof ApiError && error.status === 401) openFresh('/login');
        },
      }),
      defaultOptions: {
        queries: {
          staleTime: 15_000,
          retry: (count, error) => count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
        },
      },
    });
    if (me) queryClient.setQueryData(['me'], me);
    return queryClient;
  });
  return (
    <QueryClientProvider client={client}>
      <ToastProvider>{children}</ToastProvider>
    </QueryClientProvider>
  );
}
