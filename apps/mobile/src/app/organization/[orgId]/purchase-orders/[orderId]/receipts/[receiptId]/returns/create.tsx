import { useLocalSearchParams, useRouter } from 'expo-router';
import { CreatePurchaseReturnForm } from '../../../../../../../../features/purchase-return-module';

/** Create a return against one purchase receipt. */
export default function CreatePurchaseReturnScreen() {
  const { orgId, receiptId } = useLocalSearchParams<{
    orgId: string;
    receiptId: string;
  }>();
  const router = useRouter();
  return (
    <CreatePurchaseReturnForm
      orgId={orgId}
      receiptId={receiptId}
      onSuccess={() => router.back()}
      onBack={() => router.back()}
    />
  );
}
