import { Redirect } from 'expo-router';
import { useSession } from '../lib/auth/session';

/** Mirrors apps/web/src/routes/index.tsx: signed in -> tabs, else sign-in. */
export default function Index() {
  const { session } = useSession();
  if (session) {
    return <Redirect href="/(tabs)" />;
  }
  return <Redirect href="/(auth)/sign-in" />;
}
