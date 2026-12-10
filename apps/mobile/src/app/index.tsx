import { Redirect } from 'expo-router';
import { useSession } from '../lib/auth/session';

/**
 * Mirrors apps/web/src/routes/index.tsx: signed in -> tabs, else sign-in.
 */
export default function Index() {
  const { session, pending } = useSession();
  if (session) {
    return <Redirect href="/(tabs)" />;
  }
  // Preview builds only: hold the redirect until the preview sign-in has
  // settled, otherwise the app is already on the scaffold when the session
  // arrives. `pending` is false in every shipped build.
  if (pending) {
    return null;
  }
  return <Redirect href="/(auth)/sign-in" />;
}
