import { useLocalSearchParams, useRouter } from 'expo-router';
import { AccountCreateContainer } from '../../../../../features/accounting-module';

/** Create a chart account (online-only; accounts are not sync-writable). */
export default function CreateAccountScreen() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const router = useRouter();
  return (
    <AccountCreateContainer
      orgId={orgId}
      onSuccess={(account) =>
        router.replace(
          `/organization/${orgId}/accounting/accounts/${account.id}`,
        )
      }
      onCancel={() => router.back()}
    />
  );
}
