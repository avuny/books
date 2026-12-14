import { View, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

/** Container: calls hooks and navigation, passes copy down to the view. */
export function ItemDetails({ itemId }: { itemId: string }) {
  const { t } = useTranslation();
  return (
    <View>
      <Text>{t('item:details.title')}</Text>
      <Text>{itemId}</Text>
    </View>
  );
}
