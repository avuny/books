import { useLocalSearchParams, useRouter } from 'expo-router';
import { CreateItem } from '../../../../features/item-module';

/** Mirrors apps/web/src/routes/organization/$orgId/items/create.tsx. */
export default function CreateItemScreen() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const router = useRouter();
  return <CreateItem orgId={orgId} onSuccess={() => router.back()} />;
}
