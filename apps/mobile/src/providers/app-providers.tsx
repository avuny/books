import { useEffect, type ReactNode } from 'react';
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import * as Network from 'expo-network';
import { I18nextProvider } from 'react-i18next';
import { createConnectivityMonitor } from '../features/workspace-module/lib/connectivity';
import i18n from '../i18n';

/**
 * Providers. Mirrors apps/web/src/providers/index.tsx.
 * Note web has a typo in its provider filename
 * (langauge-provider.tsx) — do not copy the typo here.
 * QueryClient is shared in shape with web: same query keys,
 * same stale times. Offline reads bypass it (SQLite first).
 *
 * Offline continuity (#623 slice 2): the platform network
 * listener feeds TanStack's online manager (paused queries
 * resume on reconnect) and, on a settled offline -> online
 * transition, invalidates only the mode-workspace query so
 * navigation presentation revalidates against the server. It
 * starts no background data work and clears nothing.
 */
const queryClient = new QueryClient();

export function AppProviders({ children }: { children: ReactNode }) {
  useEffect(() => {
    let stopMonitor: (() => void) | undefined;
    onlineManager.setEventListener((setOnline) => {
      stopMonitor = createConnectivityMonitor({
        subscribe: (listener) => {
          void Network.getNetworkStateAsync().then((state) => {
            listener(Boolean(state.isConnected && state.isInternetReachable));
          });
          const subscription = Network.addNetworkStateListener((event) => {
            listener(
              Boolean(event.isConnected && event.isInternetReachable),
            );
          });
          return () => subscription.remove();
        },
        onOnlineChange: setOnline,
        onReconnect: () => {
          void queryClient.invalidateQueries({
            queryKey: ['mode-workspace'],
          });
        },
      });
      return () => stopMonitor?.();
    });
    return () => {
      stopMonitor?.();
      onlineManager.setEventListener(() => () => undefined);
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
    </QueryClientProvider>
  );
}
