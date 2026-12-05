import { useLocalSearchParams, useRouter } from 'expo-router';
import { PurchaseReceiptList } from '../../../../../../features/purchase-receipt-module';

/** Receipts for one purchase order. No global receipt list exists server-side. */
export default function PurchaseReceiptsScreen() {
  const { orgId, orderId } = useLocalSearchParams<{
    orgId: string;
    orderId: string;
  }>();
  const router = useRouter();
  return (
    <PurchaseReceiptList
      orgId={orgId}
      orderId={orderId}
      onOpenReceipt={(receiptId) =>
        router.push(
          `/organization/${orgId}/purchase-orders/${orderId}/receipts/${receiptId}`,
        )
      }
      onBack={() => router.back()}
    />
  );
}
