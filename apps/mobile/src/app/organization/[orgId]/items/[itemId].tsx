import { useLocalSearchParams } from 'expo-router';
import { ItemDetails } from '../../../../features/item-module';

/** Mirrors apps/web/src/routes/organization/$orgId/items/$itemId.tsx. */
export default function ItemDetailsScreen() {
  const { itemId } = useLocalSearchParams<{ itemId: string }>();
  return <ItemDetails itemId={itemId} />;
}
