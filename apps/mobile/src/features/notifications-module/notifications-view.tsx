/**
 * Notifications screen pure view. All strings arrive already translated
 * in `copy` (only the container calls `t()`); no API hooks, no
 * navigation, no `t()` here — the back tap calls `onBack` and the route
 * decides what happens.
 *
 * There is no notifications backend (see apps/mobile/TODO.md, "Phase 4
 * backend gaps"): no inbox endpoint, no unread count, no push. The
 * screen therefore shows an honest empty state and nothing else — no
 * badge count, no fabricated events, no placeholder rows.
 */
import { AppHeader, EmptyState, Screen } from '../../design-system';

export interface NotificationsCopy {
  /** Screen title (`user:menu.notifications`). */
  title: string;
  /** Honest empty-state description (`user:notifications.unavailable`). */
  unavailable: string;
  /** Back-button accessibility label (`item:create.steps.back`). */
  backLabel: string;
}

export interface NotificationsScreenViewProps {
  copy: NotificationsCopy;
  onBack: () => void;
}

export function NotificationsScreenView({
  copy,
  onBack,
}: NotificationsScreenViewProps) {
  return (
    <Screen
      testID="notifications-screen"
      header={
        <AppHeader
          title={copy.title}
          onBack={onBack}
          backLabel={copy.backLabel}
        />
      }
    >
      <EmptyState title={copy.title} description={copy.unavailable} />
    </Screen>
  );
}
