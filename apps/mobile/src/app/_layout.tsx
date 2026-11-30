import 'react-native-polyfill-globals/auto';
import '../../global.css';
import { Stack } from 'expo-router';
import { AppProviders } from '../providers/app-providers';

/**
 * Root layout. Mirrors apps/web/src/routes/__root.tsx:
 * providers first, then the route stack. Auth is a route group,
 * not a provider concern — see (auth)/_layout.tsx.
 */
export default function RootLayout() {
  return (
    <AppProviders>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="organization" />
      </Stack>
    </AppProviders>
  );
}
