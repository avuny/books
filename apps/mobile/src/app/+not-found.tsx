import { View, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

export default function NotFoundScreen() {
  const { t } = useTranslation();
  return (
    <View>
      <Text>{t('common:notFound')}</Text>
    </View>
  );
}
