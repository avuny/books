import { View, Text } from 'react-native';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

/**
 * Form. Schema comes from @avuny/contracts (item schemas), never
 * redefined here. Mirrors apps/web/src/features/item-module/forms/.
 * On submit, write locally + enqueue an outbox entry in one
 * local transaction — never call the API directly from a form.
 */
export function CreateItemForm() {
  const { t } = useTranslation();
  useForm();
  return (
    <View>
      <Text>{t('item:create.title')}</Text>
    </View>
  );
}
