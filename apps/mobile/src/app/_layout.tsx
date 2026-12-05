import 'react-native-polyfill-globals/auto';
import '../../global.css';
import { Stack } from 'expo-router';
import { ToastHost } from '../design-system/toast';
import { AppProviders } from '../providers/app-providers';

/**
 * Root layout. Mirrors apps/web/src/routes/__root.tsx:
 * providers first, then the route stack. Auth is a route group,
 * not a provider concern — see (auth)/_layout.tsx.
 *
 * `ToastHost` sits above the stack so a form can toast on success
 * and then navigate back — the message is seen on the destination
 * screen (see design-system/toast.tsx).
 */
export default function RootLayout() {
  return (
    <AppProviders>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="organization" />
        <Stack.Screen name="notifications" />
      </Stack>
      <ToastHost />
    </AppProviders>
  );
}
