import { useLocalSearchParams, useRouter } from 'expo-router';
import { ItemDetails } from '../../../../features/item-module';

/** Mirrors apps/web/src/routes/organization/$orgId/items/$itemId.tsx. */
export default function ItemDetailsScreen() {
  const { orgId, itemId } = useLocalSearchParams<{
    orgId: string;
    itemId: string;
  }>();
  const router = useRouter();
  return (
    <ItemDetails
      orgId={orgId}
      itemId={itemId}
      onBack={() => router.back()}
      onNewAdjustment={() =>
        router.push(`/organization/${orgId}/inventory-adjustments/create`)
      }
    />
  );
}
