import { FlatList, View, Text } from 'react-native';
import type { ItemDto } from '../types';
import { useTranslation } from 'react-i18next';

/**
 * Pure view. Receives already-translated copy from its container.
 * Mirrors apps/web/src/features/item-module/list/item-list.tsx,
 * with item-mobile-card.tsx as the row — FlatList, not a table.
 * Scaffold only: wire to useListItems + local SQLite in Phase 1.
 */
export function ItemList() {
  const { t } = useTranslation();
  return (
    <View>
      <Text>{t('item:list.title')}</Text>
      <FlatList data={[] as ItemDto[]} renderItem={() => null} keyExtractor={(item) => item.id} />
    </View>
  );
}
