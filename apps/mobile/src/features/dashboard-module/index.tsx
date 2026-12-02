import { View, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

/**
 * Dashboard. Server module on dev:
 * apps/server/src/api/modules/dashboard (money, stock, aging,
 * activity, attention, chart, documents widgets).
 * Widgets are permission-filtered on the server; the phone
 * renders whatever the server returns, and nothing more.
 * Scaffold only.
 */
export function DashboardView() {
  const { t } = useTranslation();
  return (
    <View>
      <Text>{t('dashboard:title')}</Text>
    </View>
  );
}
