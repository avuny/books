import { useLocalSearchParams, useRouter } from 'expo-router';
import { InventoryAdjustmentDetails } from '../../../../features/inventory-adjustment-module';

/** Mirrors apps/web/src/routes/organization/$orgId/inventory-adjustments/$adjustmentId.tsx. */
export default function InventoryAdjustmentDetailsScreen() {
  const { orgId, adjustmentId } = useLocalSearchParams<{
    orgId: string;
    adjustmentId: string;
  }>();
  const router = useRouter();
  return (
    <InventoryAdjustmentDetails
      orgId={orgId}
      adjustmentId={adjustmentId}
      onBack={() => router.back()}
    />
  );
}
