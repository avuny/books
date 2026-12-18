import { useLocalSearchParams, useRouter } from 'expo-router';
import { ItemList } from '../../../../features/item-module';

/** Mirrors apps/web/src/routes/organization/$orgId/items/index.tsx. */
export default function ItemsScreen() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const router = useRouter();
  return (
    <ItemList
      orgId={orgId}
      onViewItem={(itemId) =>
        router.push(`/organization/${orgId}/items/${itemId}`)
      }
      onCreateItem={() => router.push(`/organization/${orgId}/items/create`)}
    />
  );
}
