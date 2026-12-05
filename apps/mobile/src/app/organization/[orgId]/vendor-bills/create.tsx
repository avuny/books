import { useLocalSearchParams, useRouter } from 'expo-router';
import { CreateVendorBillForm } from '../../../../features/vendor-bill-module';

/**
 * Mirrors apps/web/src/routes/organization/$orgId/vendor-bills/create.tsx.
 * Prefill params (from a receipt detail "Create bill"): vendorId,
 * orderId, receiptId.
 */
export default function CreateVendorBillScreen() {
  const { orgId, vendorId, orderId, receiptId } = useLocalSearchParams<{
    orgId: string;
    vendorId?: string;
    orderId?: string;
    receiptId?: string;
  }>();
  const router = useRouter();
  return (
    <CreateVendorBillForm
      orgId={orgId}
      initialVendorId={vendorId}
      initialOrderId={orderId}
      initialReceiptId={receiptId}
      onSuccess={(billId) =>
        router.replace(`/organization/${orgId}/vendor-bills/${billId}`)
      }
      onBack={() => router.back()}
    />
  );
}
