import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { EmptyState, Screen } from '../../design-system';
import { useOrg } from '../../providers/org-context';
import { ItemList } from '../../features/item-module';
import { useMyPermissions } from '../../features/permissions-module/permissions-api';
import { hasPermission } from '../../features/permissions-module/lib/permissions';
import { MoreAction } from '../../features/more-module/more-action';

/**
 * Inventory tab: items list. The org comes from the shared OrgProvider
 * (tabs are not nested under organization/[orgId]); without an org
 * there is nothing to list, so a real empty state is shown instead of
 * a list that cannot load. The Create button is offered only to
 * callers holding `create:item` (fail closed while permissions load).
 */
export default function ItemsScreen() {
  const { t } = useTranslation();
  const { orgId } = useOrg();
  const router = useRouter();
  const { data: permissions } = useMyPermissions(orgId ?? '');

  if (!orgId) {
    return (
      <Screen>
        <EmptyState
          title={t('dashboard:ui.series.inventory')}
          description={t('organization:noOrg')}
          glyph="▦"
        />
      </Screen>
    );
  }

  return (
    <ItemList
      headerAction={<MoreAction />}
      orgId={orgId}
      onViewItem={(itemId) =>
        router.push(`/organization/${orgId}/items/${itemId}`)
      }
      onCreateItem={
        hasPermission(permissions, 'create:item')
          ? () => router.push(`/organization/${orgId}/items/create`)
          : undefined
      }
    />
  );
}
