import { useLocalSearchParams, useRouter } from 'expo-router';
import { VendorList } from '../../../../features/vendor-bill-module';

/** Mirrors apps/web/src/routes/organization/$orgId/vendors/index.tsx. */
export default function VendorsScreen() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const router = useRouter();
  return (
    <VendorList
      orgId={orgId}
      onOpenVendor={(partyId) =>
        router.push(`/organization/${orgId}/vendors/${partyId}`)
      }
    />
  );
}
