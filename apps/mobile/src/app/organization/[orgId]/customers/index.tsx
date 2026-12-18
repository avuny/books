import { useLocalSearchParams, useRouter } from 'expo-router';
import { PartyList } from '../../../../features/party-module';
import { useMyPermissions } from '../../../../features/permissions-module/permissions-api';
import { hasPermission } from '../../../../features/permissions-module/lib/permissions';

/** Mirrors apps/web/src/routes/organization/$orgId/customers/index.tsx. */
export default function CustomersScreen() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const router = useRouter();
  const { data: permissions } = useMyPermissions(orgId);
  return (
    <PartyList
      orgId={orgId}
      role="CUSTOMER"
      onSelectParty={(party) =>
        router.push(`/organization/${orgId}/customers/${party.id}`)
      }
      onCreate={
        hasPermission(permissions, 'create:customer')
          ? () => router.push(`/organization/${orgId}/customers/create`)
          : undefined
      }
    />
  );
}
