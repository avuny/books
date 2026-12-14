import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';

/**
 * Providers. Mirrors apps/web/src/providers/index.tsx.
 * Note web has a typo in its provider filename
 * (langauge-provider.tsx) — do not copy the typo here.
 * QueryClient is shared in shape with web: same query keys,
 * same stale times. Offline reads bypass it (SQLite first).
 */
const queryClient = new QueryClient();

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
    </QueryClientProvider>
  );
}
