import { Stack } from 'expo-router';

/**
 * Mirrors apps/web/src/routes/organization/$orgId/route.tsx.
 * The orgId param is the tenant. It is never trusted from the URL
 * for authorisation — the server checks it against the JWT.
 */
export default function OrgLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
