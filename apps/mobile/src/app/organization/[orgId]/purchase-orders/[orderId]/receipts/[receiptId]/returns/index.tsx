import { useLocalSearchParams, useRouter } from 'expo-router';
import { PurchaseReturnList } from '../../../../../../../../features/purchase-return-module';

/** Returns for one purchase receipt. No global return list exists server-side. */
export default function PurchaseReturnsScreen() {
  const { orgId, orderId, receiptId } = useLocalSearchParams<{
    orgId: string;
    orderId: string;
    receiptId: string;
  }>();
  const router = useRouter();
  return (
    <PurchaseReturnList
      orgId={orgId}
      receiptId={receiptId}
      onOpenReturn={(returnId) =>
        router.push(
          `/organization/${orgId}/purchase-orders/${orderId}/receipts/${receiptId}/returns/${returnId}`,
        )
      }
      onBack={() => router.back()}
    />
  );
}
