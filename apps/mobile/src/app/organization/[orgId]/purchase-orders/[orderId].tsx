import { useLocalSearchParams, useRouter } from 'expo-router';
import { PurchaseOrderDetails } from '../../../../features/purchase-order-module';

/** Mirrors apps/web/src/routes/organization/$orgId/purchase-orders/$orderId.tsx. */
export default function PurchaseOrderDetailsScreen() {
  const { orgId, orderId } = useLocalSearchParams<{
    orgId: string;
    orderId: string;
  }>();
  const router = useRouter();
  return (
    <PurchaseOrderDetails
      orgId={orgId}
      orderId={orderId}
      onBack={() => router.back()}
      onOpenReceipt={(receiptId) =>
        router.push(
          `/organization/${orgId}/purchase-orders/${orderId}/receipts/${receiptId}`,
        )
      }
    />
  );
}
