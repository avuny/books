import { useLocalSearchParams, useRouter } from 'expo-router';
import { RecordVendorPaymentForm } from '../../../../features/vendor-payment-module';

/**
 * Mirrors apps/web/src/routes/organization/$orgId/vendor-payments/record.tsx.
 * Prefill params (from a bill or vendor detail "Record payment"):
 * billId, vendorId.
 */
export default function RecordVendorPaymentScreen() {
  const { orgId, billId, vendorId } = useLocalSearchParams<{
    orgId: string;
    billId?: string;
    vendorId?: string;
  }>();
  const router = useRouter();
  return (
    <RecordVendorPaymentForm
      orgId={orgId}
      initialBillId={billId}
      initialVendorId={vendorId}
      onSuccess={(paymentId) =>
        router.replace(`/organization/${orgId}/vendor-payments/${paymentId}`)
      }
      onBack={() => router.back()}
    />
  );
}
