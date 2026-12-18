import { useLocalSearchParams, useRouter } from 'expo-router';
import { PurchaseReceiptDetails } from '../../../../../../features/purchase-receipt-module';

/** Receipt detail, reached from a purchase order's receipts list. */
export default function PurchaseReceiptDetailsScreen() {
  const { orgId, orderId, receiptId } = useLocalSearchParams<{
    orgId: string;
    orderId: string;
    receiptId: string;
  }>();
  const router = useRouter();
  return (
    <PurchaseReceiptDetails
      orgId={orgId}
      receiptId={receiptId}
      onBack={() => router.back()}
      onCreateBill={() =>
        router.push(
          `/organization/${orgId}/vendor-bills/create?orderId=${orderId}&receiptId=${receiptId}`,
        )
      }
      onOpenReturn={(returnId) =>
        router.push(
          `/organization/${orgId}/purchase-orders/${orderId}/receipts/${receiptId}/returns/${returnId}`,
        )
      }
      onCreateReturn={() =>
        router.push(
          `/organization/${orgId}/purchase-orders/${orderId}/receipts/${receiptId}/returns/create`,
        )
      }
    />
  );
}
