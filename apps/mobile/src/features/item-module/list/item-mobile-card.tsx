import { View, Text } from 'react-native';

/** Row card. Mirrors apps/web/src/features/item-module/list/item-mobile-card.tsx. */
export function ItemMobileCard({ name }: { name: string }) {
  return (
    <View>
      <Text>{name}</Text>
    </View>
  );
}
