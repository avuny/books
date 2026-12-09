import { useLocalSearchParams, useRouter } from 'expo-router';
import { VendorBillDetails } from '../../../../features/vendor-bill-module';

/** Mirrors apps/web/src/routes/organization/$orgId/vendor-bills/$billId.tsx. */
export default function VendorBillDetailsScreen() {
  const { orgId, billId } = useLocalSearchParams<{
    orgId: string;
    billId: string;
  }>();
  const router = useRouter();
  return (
    <VendorBillDetails
      orgId={orgId}
      billId={billId}
      onBack={() => router.back()}
      onRecordPayment={() =>
        router.push(
          `/organization/${orgId}/vendor-payments/record?billId=${billId}`,
        )
      }
      onOpenPayment={(paymentId) =>
        router.push(`/organization/${orgId}/vendor-payments/${paymentId}`)
      }
    />
  );
}
