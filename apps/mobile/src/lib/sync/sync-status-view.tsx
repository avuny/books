import { View, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

/**
 * Sync state in the UI. Every record shows pending / synced /
 * failed, and settings shows "last synced …".
 * Scaffold only: wire to sync_state + outbox counts in Phase 1.
 */
export function SyncStatusView() {
  const { t } = useTranslation();
  return (
    <View>
      <Text>{t('sync:lastSynced')}</Text>
    </View>
  );
}
