import { useLocalSearchParams, useRouter } from 'expo-router';
import { AccountsContainer } from '../../../../../features/accounting-module';
import { useMyPermissions } from '../../../../../features/permissions-module/permissions-api';
import { hasPermission } from '../../../../../features/permissions-module/lib/permissions';

/** Chart of accounts. The More launcher's "Accounting" entry lands here. */
export default function AccountsScreen() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const router = useRouter();
  const { data: permissions } = useMyPermissions(orgId);
  return (
    <AccountsContainer
      orgId={orgId}
      onOpenAccount={(accountId) =>
        router.push(`/organization/${orgId}/accounting/accounts/${accountId}`)
      }
      onNewAccount={
        hasPermission(permissions, 'create:accounting')
          ? () =>
              router.push(`/organization/${orgId}/accounting/accounts/create`)
          : undefined
      }
    />
  );
}
