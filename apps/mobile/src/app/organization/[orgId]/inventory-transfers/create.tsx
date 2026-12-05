import { useLocalSearchParams, useRouter } from 'expo-router';
import { CreateInventoryTransfer } from '../../../../features/inventory-transfer-module';

/** Mirrors apps/web/src/routes/organization/$orgId/inventory-transfers/create.tsx. */
export default function CreateInventoryTransferScreen() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const router = useRouter();
  return (
    <CreateInventoryTransfer orgId={orgId} onSuccess={() => router.back()} />
  );
}
