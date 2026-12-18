import { useLocalSearchParams, useRouter } from 'expo-router';
import { JournalDetailContainer } from '../../../../../features/accounting-module';

/** Journal entry detail with lines and Post/Reverse actions. */
export default function JournalEntryDetailsScreen() {
  const { orgId, entryId } = useLocalSearchParams<{
    orgId: string;
    entryId: string;
  }>();
  const router = useRouter();
  return (
    <JournalDetailContainer
      orgId={orgId}
      entryId={entryId}
      onBack={() => router.back()}
    />
  );
}
