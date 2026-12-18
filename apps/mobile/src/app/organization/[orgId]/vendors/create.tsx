import { useLocalSearchParams, useRouter } from 'expo-router';
import { CreatePartyForm } from '../../../../features/party-module';

/** Mirrors apps/web/src/routes/organization/$orgId/vendors/create.tsx. */
export default function CreateVendorScreen() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const router = useRouter();
  return (
    <CreatePartyForm
      orgId={orgId}
      role="VENDOR"
      onSuccess={() => router.back()}
      onCancel={() => router.back()}
    />
  );
}
