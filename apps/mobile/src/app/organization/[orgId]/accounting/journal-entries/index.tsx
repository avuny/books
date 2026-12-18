import { useLocalSearchParams, useRouter } from 'expo-router';
import { JournalListContainer } from '../../../../../features/accounting-module';
import { useMyPermissions } from '../../../../../features/permissions-module/permissions-api';
import { hasPermission } from '../../../../../features/permissions-module/lib/permissions';

/** Journal entries list. */
export default function JournalEntriesScreen() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const router = useRouter();
  const { data: permissions } = useMyPermissions(orgId);
  return (
    <JournalListContainer
      orgId={orgId}
      onOpenEntry={(entryId) =>
        router.push(
          `/organization/${orgId}/accounting/journal-entries/${entryId}`,
        )
      }
      onNewEntry={
        // The server journal-create route checks `create:accounting`
        // (no grantable journal-only key exists in the registry).
        hasPermission(permissions, 'create:accounting')
          ? () =>
              router.push(
                `/organization/${orgId}/accounting/journal-entries/create`,
              )
          : undefined
      }
    />
  );
}
