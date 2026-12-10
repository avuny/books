import { useRouter } from 'expo-router';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { EmptyState, Screen } from '../../design-system';
import { useOrg } from '../../providers/org-context';
import { ItemList } from '../../features/item-module';
import { useMyPermissions } from '../../features/permissions-module/permissions-api';
import { hasPermission } from '../../features/permissions-module/lib/permissions';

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

  // TEMPORARY launch probe (capture run 48551320760): the tab screens paint
  // an empty content area while the tab bar draws. Remove once the capture
  // run is green.
  console.log(
    '[preview-probe] items render: orgId=',
    orgId ?? 'null',
    'permissions=',
    permissions ? 'loaded' : 'null',
  );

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
    <>
      <Text style={{ color: '#ff0000' }}>PROBE-RED-TEXT</Text>
      <ItemList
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
    </>
  );
}
