import { useRouter } from 'expo-router';
import { NotificationsView } from '../features/notifications-module';

/**
 * Notifications screen. There is no notifications backend (see
 * apps/mobile/TODO.md, "Phase 4 backend gaps", gap 1), so the screen
 * honestly reports that notifications are not available yet — no badge,
 * no fabricated events. Reached from the bell in the Home header.
 */
export default function NotificationsScreen() {
  const router = useRouter();
  return <NotificationsView onBack={() => router.back()} />;
}
