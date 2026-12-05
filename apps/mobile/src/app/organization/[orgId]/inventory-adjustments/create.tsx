import { useLocalSearchParams, useRouter } from 'expo-router';
import { CreateInventoryAdjustment } from '../../../../features/inventory-adjustment-module';

/** Mirrors apps/web/src/routes/organization/$orgId/inventory-adjustments/create.tsx. */
export default function CreateInventoryAdjustmentScreen() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const router = useRouter();
  return (
    <CreateInventoryAdjustment orgId={orgId} onSuccess={() => router.back()} />
  );
}
