import { useLocalSearchParams, useRouter } from 'expo-router';
import { PurchaseReturnDetails } from '../../../../../../../../features/purchase-return-module';

/** Return detail, reached from a receipt's returns list. */
export default function PurchaseReturnDetailsScreen() {
  const { orgId, returnId } = useLocalSearchParams<{
    orgId: string;
    returnId: string;
  }>();
  const router = useRouter();
  return (
    <PurchaseReturnDetails
      orgId={orgId}
      returnId={returnId}
      onBack={() => router.back()}
    />
  );
}
