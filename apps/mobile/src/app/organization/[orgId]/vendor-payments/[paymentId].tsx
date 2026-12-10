import { useLocalSearchParams, useRouter } from 'expo-router';
import { VendorPaymentDetails } from '../../../../features/vendor-payment-module';

/** Mirrors apps/web/src/routes/organization/$orgId/vendor-payments/$paymentId.tsx. */
export default function VendorPaymentDetailsScreen() {
  const { orgId, paymentId } = useLocalSearchParams<{
    orgId: string;
    paymentId: string;
  }>();
  const router = useRouter();
  return (
    <VendorPaymentDetails
      orgId={orgId}
      paymentId={paymentId}
      onBack={() => router.back()}
      onOpenBill={(billId) =>
        router.push(`/organization/${orgId}/vendor-bills/${billId}`)
      }
    />
  );
}
