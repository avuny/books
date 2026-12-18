import { useLocalSearchParams, useRouter } from 'expo-router';
import { PartyDetails } from '../../../../features/party-module';

/** Mirrors apps/web/src/routes/organization/$orgId/customers/$partyId.tsx. */
export default function CustomerDetailsScreen() {
  const { orgId, partyId } = useLocalSearchParams<{
    orgId: string;
    partyId: string;
  }>();
  const router = useRouter();
  return (
    <PartyDetails
      orgId={orgId}
      partyId={partyId}
      onBack={() => router.back()}
      onRecordPayment={(id) =>
        router.push(
          `/organization/${orgId}/customer-payments/record?partyId=${encodeURIComponent(id)}`,
        )
      }
    />
  );
}
