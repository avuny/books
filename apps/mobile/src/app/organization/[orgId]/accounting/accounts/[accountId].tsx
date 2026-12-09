import { useLocalSearchParams, useRouter } from 'expo-router';
import { AccountDetailContainer } from '../../../../../features/accounting-module';

/** Account detail with general ledger. */
export default function AccountDetailScreen() {
  const { orgId, accountId } = useLocalSearchParams<{
    orgId: string;
    accountId: string;
  }>();
  const router = useRouter();
  return (
    <AccountDetailContainer
      orgId={orgId}
      accountId={accountId}
      onBack={() => router.back()}
      onOpenAccount={(childId) =>
        router.push(`/organization/${orgId}/accounting/accounts/${childId}`)
      }
    />
  );
}
