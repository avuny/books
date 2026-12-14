import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';

/**
 * Tab bar. Web has a sidebar (packages/ui sidebar); mobile has tabs.
 * Tabs are navigation only — permission checks stay on the server.
 */
export default function TabsLayout() {
  const { t } = useTranslation();
  return (
    <Tabs screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" options={{ title: t('dashboard:title') }} />
      <Tabs.Screen name="items" options={{ title: t('item:list.title') }} />
      <Tabs.Screen name="sales-orders" options={{ title: t('salesOrder:list.title') }} />
      <Tabs.Screen name="settings" options={{ title: t('settings:title') }} />
    </Tabs>
  );
}
