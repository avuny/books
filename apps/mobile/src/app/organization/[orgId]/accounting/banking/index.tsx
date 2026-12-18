import { useLocalSearchParams, useRouter } from 'expo-router';
import { BankingContainer } from '../../../../../features/accounting-module';

/** Banking / cash: CASH and BANK chart subtrees with balances. */
export default function BankingScreen() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const router = useRouter();
  return (
    <BankingContainer
      orgId={orgId}
      onOpenAccount={(accountId) =>
        router.push(`/organization/${orgId}/accounting/accounts/${accountId}`)
      }
    />
  );
}
