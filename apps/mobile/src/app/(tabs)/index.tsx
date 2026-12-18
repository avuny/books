import { useRouter } from 'expo-router';
import { DashboardView } from '../../features/dashboard-module';
import { activityDetailHref } from '../../features/dashboard-module/lib/activity-feed';
import { quickActionHref } from '../../features/dashboard-module/lib/home';
import { useOrg } from '../../providers/org-context';
import { MoreAction } from '../../features/more-module/more-action';

/**
 * Organisation home. Server module: apps/server/src/api/modules/dashboard (dev).
 * The header bell opens the notifications screen, which honestly reports
 * that no notifications backend exists yet (see apps/mobile/TODO.md,
 * "Phase 4 backend gaps", gap 1).
 *
 * Quick actions and activity taps navigate to real Phase 3 routes:
 * `quickActionHref` / `activityDetailHref` return `null` when there is
 * no destination (no org, or a row whose entity has no detail route),
 * and a null tap does nothing — no dead navigation, no dialog.
 */
export default function DashboardScreen() {
  const router = useRouter();
  const { orgId } = useOrg();
  return (
    <DashboardView
      headerAction={<MoreAction />}
      onOpenNotifications={() => router.push('/notifications')}
      onAction={(key) => {
        if (!orgId) return;
        const href = quickActionHref(key, orgId);
        if (href) router.push(href);
      }}
      onOpenActivity={(row) => {
        if (!orgId) return;
        const href = activityDetailHref(row, orgId);
        if (href) router.push(href);
      }}
    />
  );
}
