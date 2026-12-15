import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { EmptyState, Screen } from '../../design-system';
import { useOrg } from '../../providers/org-context';
import { VendorBillList } from '../../features/vendor-bill-module';
import { useMyPermissions } from '../../features/permissions-module/permissions-api';
import { hasPermission } from '../../features/permissions-module/lib/permissions';
import { MoreAction } from '../../features/more-module/more-action';

/**
 * Purchases tab: vendor bills list. Bills are the primary purchases
 * destination; purchase orders, vendor payments and receipts are
 * reached from the More launcher and from bill/order details. The
 * Create button is offered only to callers holding
 * `create:vendor-bill` (fail closed while permissions load).
 */
export default function PurchasesScreen() {
  const { t } = useTranslation();
  const { orgId } = useOrg();
  const router = useRouter();
  const { data: permissions } = useMyPermissions(orgId ?? '');

  if (!orgId) {
    return (
      <Screen>
        <EmptyState
          title={t('dashboard:ui.series.purchases')}
          description={t('organization:noOrg')}
          glyph="▣"
        />
      </Screen>
    );
  }

  return (
    <VendorBillList
      headerAction={<MoreAction />}
      orgId={orgId}
      onOpenBill={(billId) =>
        router.push(`/organization/${orgId}/vendor-bills/${billId}`)
      }
      onCreate={
        hasPermission(permissions, 'create:vendor-bill')
          ? () => router.push(`/organization/${orgId}/vendor-bills/create`)
          : undefined
      }
    />
  );
}
