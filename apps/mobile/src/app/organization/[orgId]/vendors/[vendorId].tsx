import { useLocalSearchParams, useRouter } from 'expo-router';
import { VendorDetails } from '../../../../features/vendor-bill-module';

/** Mirrors apps/web/src/routes/organization/$orgId/vendors/$vendorId.tsx. */
export default function VendorDetailsScreen() {
  const { orgId, vendorId } = useLocalSearchParams<{
    orgId: string;
    vendorId: string;
  }>();
  const router = useRouter();
  return (
    <VendorDetails
      orgId={orgId}
      partyId={vendorId}
      onBack={() => router.back()}
      onOpenBill={(billId) =>
        router.push(`/organization/${orgId}/vendor-bills/${billId}`)
      }
      onRecordPayment={(id) =>
        router.push(
          `/organization/${orgId}/vendor-payments/record?vendorId=${encodeURIComponent(id)}`,
        )
      }
    />
  );
}
