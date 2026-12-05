import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nextProvider } from 'react-i18next';
import i18n, { restoreLocale } from '../i18n';
import { OrgProvider } from './org-context';

/**
 * Providers. Mirrors apps/web/src/providers/index.tsx.
 * Note web has a typo in its provider filename
 * (langauge-provider.tsx) — do not copy the typo here.
 * QueryClient is shared in shape with web: same query keys,
 * same stale times. Offline reads bypass it (SQLite first).
 * OrgProvider sits inside the QueryClientProvider (it runs
 * useMyOrganizations) and above the route stack, so the tab shell
 * and every screen share one current-org selection.
 */
const queryClient = new QueryClient();

export function AppProviders({ children }: { children: ReactNode }) {
  // Restore the persisted locale before the first content render:
  // without the gate, an Arabic user would see one English frame
  // (and a restart to apply RTL would itself reset the language).
  // Rendering null until the restore settles keeps the first paint
  // in the right language. A storage failure resolves to the default
  // locale, so this never blocks the app.
  const [localeReady, setLocaleReady] = useState(false);
  useEffect(() => {
    let live = true;
    void restoreLocale().finally(() => {
      if (live) setLocaleReady(true);
    });
    return () => {
      live = false;
    };
  }, []);
  if (!localeReady) return null;
  return (
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <OrgProvider>{children}</OrgProvider>
      </I18nextProvider>
    </QueryClientProvider>
  );
}
