/**
 * Notifications screen container. Only the container calls
 * `useTranslation`; it builds already-translated `copy` and passes it
 * to the pure `NotificationsScreenView`. The feature never navigates:
 * the back tap calls `onBack` and the route decides what happens.
 *
 * Copy keys are all real contracts keys — nothing is invented:
 * - title: `user:menu.notifications` ("Notifications" / "الإشعارات")
 * - unavailable: `user:notifications.unavailable` (added with this
 *   screen; the `user` module owned the notifications label already)
 * - backLabel: `item:create.steps.back` ("Back" / "رجوع")
 *
 * No API call is made here: no notifications endpoint exists to call.
 * When a backend lands (see apps/mobile/TODO.md, "Phase 4 backend
 * gaps", gap 1), this container gains the list query and the view gains
 * rows, unread/read state and mark-as-read actions.
 */
import { useTranslation } from 'react-i18next';
import {
  NotificationsScreenView,
  type NotificationsCopy,
} from './notifications-view';

export interface NotificationsViewProps {
  /** Back tap. The route decides the destination (router.back()). */
  onBack: () => void;
}

export function NotificationsView({ onBack }: NotificationsViewProps) {
  const { t } = useTranslation();

  const copy: NotificationsCopy = {
    title: t('user:menu.notifications'),
    unavailable: t('user:notifications.unavailable'),
    backLabel: t('item:create.steps.back'),
  };

  return <NotificationsScreenView copy={copy} onBack={onBack} />;
}

export { NotificationsScreenView } from './notifications-view';
export type { NotificationsCopy } from './notifications-view';
