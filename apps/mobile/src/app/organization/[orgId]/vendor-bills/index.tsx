import { useLocalSearchParams, useRouter } from 'expo-router';
import { VendorBillList } from '../../../../features/vendor-bill-module';

/** Mirrors apps/web/src/routes/organization/$orgId/vendor-bills/index.tsx. */
export default function VendorBillsScreen() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const router = useRouter();
  return (
    <VendorBillList
      orgId={orgId}
      onOpenBill={(billId) =>
        router.push(`/organization/${orgId}/vendor-bills/${billId}`)
      }
      onCreate={() => router.push(`/organization/${orgId}/vendor-bills/create`)}
    />
  );
}
