import { useLocalSearchParams, useRouter } from 'expo-router';
import { InventoryTransferList } from '../../../../features/inventory-transfer-module';
import { useMyPermissions } from '../../../../features/permissions-module/permissions-api';
import { hasPermission } from '../../../../features/permissions-module/lib/permissions';

/** Mirrors apps/web/src/routes/organization/$orgId/inventory-transfers/index.tsx. */
export default function InventoryTransfersScreen() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const router = useRouter();
  const { data: permissions } = useMyPermissions(orgId);
  return (
    <InventoryTransferList
      orgId={orgId}
      onViewTransfer={(transferId) =>
        router.push(`/organization/${orgId}/inventory-transfers/${transferId}`)
      }
      onCreateTransfer={
        hasPermission(permissions, 'create:inventory-transfer')
          ? () =>
              router.push(`/organization/${orgId}/inventory-transfers/create`)
          : undefined
      }
    />
  );
}
