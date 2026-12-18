import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { EmptyState, Screen } from '../../design-system';
import { useOrg } from '../../providers/org-context';
import { SalesOrderList } from '../../features/sales-order-module';
import { useMyPermissions } from '../../features/permissions-module/permissions-api';
import { hasPermission } from '../../features/permissions-module/lib/permissions';
import { MoreAction } from '../../features/more-module/more-action';

/**
 * Sales tab: sales orders list. The org comes from the shared
 * OrgProvider (tabs are not nested under organization/[orgId]). The
 * Create button is offered only to callers holding
 * `create:sales-order` (fail closed while permissions load).
 */
export default function SalesOrdersScreen() {
  const { t } = useTranslation();
  const { orgId } = useOrg();
  const router = useRouter();
  const { data: permissions } = useMyPermissions(orgId ?? '');

  if (!orgId) {
    return (
      <Screen>
        <EmptyState
          title={t('dashboard:ui.series.sales')}
          description={t('organization:noOrg')}
          glyph="◆"
        />
      </Screen>
    );
  }

  return (
    <SalesOrderList
      headerAction={<MoreAction />}
      orgId={orgId}
      onSelectOrder={(order) =>
        router.push(`/organization/${orgId}/sales-orders/${order.id}`)
      }
      onCreate={
        hasPermission(permissions, 'create:sales-order')
          ? () => router.push(`/organization/${orgId}/sales-orders/create`)
          : undefined
      }
    />
  );
}
