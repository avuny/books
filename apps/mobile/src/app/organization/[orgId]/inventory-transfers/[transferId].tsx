import { useLocalSearchParams, useRouter } from 'expo-router';
import { InventoryTransferDetails } from '../../../../features/inventory-transfer-module';

/** Mirrors apps/web/src/routes/organization/$orgId/inventory-transfers/$transferId.tsx. */
export default function InventoryTransferDetailsScreen() {
  const { orgId, transferId } = useLocalSearchParams<{
    orgId: string;
    transferId: string;
  }>();
  const router = useRouter();
  return (
    <InventoryTransferDetails
      orgId={orgId}
      transferId={transferId}
      onBack={() => router.back()}
    />
  );
}
