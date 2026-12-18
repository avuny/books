import { useLocalSearchParams, useRouter } from 'expo-router';
import { PurchaseOrderList } from '../../../../features/purchase-order-module';
import { useMyPermissions } from '../../../../features/permissions-module/permissions-api';
import { hasPermission } from '../../../../features/permissions-module/lib/permissions';

/** Mirrors apps/web/src/routes/organization/$orgId/purchase-orders/index.tsx. */
export default function PurchaseOrdersScreen() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const router = useRouter();
  const { data: permissions } = useMyPermissions(orgId);
  return (
    <PurchaseOrderList
      orgId={orgId}
      onOpenOrder={(orderId) =>
        router.push(`/organization/${orgId}/purchase-orders/${orderId}`)
      }
      onCreate={
        hasPermission(permissions, 'create:purchase-order')
          ? () =>
              router.push(`/organization/${orgId}/purchase-orders/create`)
          : undefined
      }
    />
  );
}
