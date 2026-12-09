import { useLocalSearchParams, useRouter } from 'expo-router';
import { CreatePartyForm } from '../../../../features/party-module';

/** Mirrors apps/web/src/routes/organization/$orgId/customers/create.tsx. */
export default function CreateCustomerScreen() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const router = useRouter();
  return (
    <CreatePartyForm
      orgId={orgId}
      role="CUSTOMER"
      onSuccess={() => router.back()}
      onCancel={() => router.back()}
    />
  );
}
