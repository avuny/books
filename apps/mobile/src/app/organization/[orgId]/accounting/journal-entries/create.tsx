import { useLocalSearchParams, useRouter } from 'expo-router';
import { JournalCreateContainer } from '../../../../../features/accounting-module';

/** Create a journal entry as a DRAFT (online-only; journals are not sync-writable). */
export default function CreateJournalEntryScreen() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const router = useRouter();
  return (
    <JournalCreateContainer
      orgId={orgId}
      onSuccess={(entry) =>
        router.replace(
          `/organization/${orgId}/accounting/journal-entries/${entry.id}`,
        )
      }
      onCancel={() => router.back()}
    />
  );
}
