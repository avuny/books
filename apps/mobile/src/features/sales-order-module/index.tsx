import { View, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

/**
 * Sales orders. Mirrors apps/web/src/features/sales-order-module.
 * Financial: a sales order is created offline as a draft with a
 * client UUIDv7 id, then posted only through POST /sync/mutations.
 * Never post money from a form directly. Scaffold only.
 */
export function SalesOrderList() {
  const { t } = useTranslation();
  return (
    <View>
      {/*
        The scaffold used the wrong namespace (`salesOrder:`);
        the contracts namespace is `sales-order` (same fix as
        app/(tabs)/_layout.tsx).
      */}
      <Text>{t('sales-order:list.title')}</Text>
    </View>
  );
}
