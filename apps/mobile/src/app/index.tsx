import { Redirect, useSegments } from 'expo-router';
import { useSession } from '../lib/auth/session';

/**
 * Mirrors apps/web/src/routes/index.tsx: signed in -> tabs, else sign-in.
 *
 * TEMPORARY launch probe (capture run 48453160112): the app rendered a
 * blank screen after the preview sign-in, with no JS error in logcat.
 * These logs show, in logcat, whether the session resolved, which
 * redirect fired and which route is active. Remove once the capture
 * run is green.
 */
export default function Index() {
  const { session, pending } = useSession();
  const segments = useSegments();
  console.log(
    '[preview-probe] index: session=',
    session ? 'present' : 'null',
    'segments=',
    segments.join('/'),
  );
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
