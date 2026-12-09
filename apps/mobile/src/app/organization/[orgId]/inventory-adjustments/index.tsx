import { useLocalSearchParams, useRouter } from 'expo-router';
import { InventoryAdjustmentList } from '../../../../features/inventory-adjustment-module';
import { useMyPermissions } from '../../../../features/permissions-module/permissions-api';
import { hasPermission } from '../../../../features/permissions-module/lib/permissions';

/** Mirrors apps/web/src/routes/organization/$orgId/inventory-adjustments/index.tsx. */
export default function InventoryAdjustmentsScreen() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const router = useRouter();
  const { data: permissions } = useMyPermissions(orgId);
  return (
    <InventoryAdjustmentList
      orgId={orgId}
      onViewAdjustment={(adjustmentId) =>
        router.push(
          `/organization/${orgId}/inventory-adjustments/${adjustmentId}`,
        )
      }
      onCreateAdjustment={
        hasPermission(permissions, 'create:inventory-adjustment')
          ? () =>
              router.push(
                `/organization/${orgId}/inventory-adjustments/create`,
              )
          : undefined
      }
    />
  );
}
