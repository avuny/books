import { useLocalSearchParams, useRouter } from 'expo-router';
import { CreatePurchaseOrderForm } from '../../../../features/purchase-order-module';

/** Mirrors apps/web/src/routes/organization/$orgId/purchase-orders/create.tsx. */
export default function CreatePurchaseOrderScreen() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const router = useRouter();
  return (
    <CreatePurchaseOrderForm
      orgId={orgId}
      onSuccess={(orderId) =>
        router.replace(`/organization/${orgId}/purchase-orders/${orderId}`)
      }
      onBack={() => router.back()}
    />
  );
}
