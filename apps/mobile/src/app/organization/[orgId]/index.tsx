import { useLocalSearchParams, useRouter } from 'expo-router';
import { DashboardView } from '../../../features/dashboard-module';
import { activityDetailHref } from '../../../features/dashboard-module/lib/activity-feed';
import { quickActionHref } from '../../../features/dashboard-module/lib/home';

/**
 * Mirrors apps/web/src/routes/organization/$orgId/index.tsx. The org id
 * comes from the URL; picking another org in the switcher navigates to
 * that org's home so the URL stays the source of truth for the org.
 *
 * Quick actions and activity taps navigate to real Phase 3 routes:
 * `quickActionHref` / `activityDetailHref` return `null` when there is
 * no destination (a row whose entity has no detail route), and a null
 * tap does nothing — no dead navigation, no dialog.
 */
export default function OrgHomeScreen() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const router = useRouter();
  return (
    <DashboardView
      orgId={orgId}
      onOpenNotifications={() => router.push('/notifications')}
      onAction={(key) => {
        const href = quickActionHref(key, orgId);
        if (href) router.push(href);
      }}
      onOpenActivity={(row) => {
        const href = activityDetailHref(row, orgId);
        if (href) router.push(href);
      }}
      onOrgChange={(id) =>
        router.replace({
          pathname: '/organization/[orgId]',
          params: { orgId: id },
        })
      }
    />
  );
}
