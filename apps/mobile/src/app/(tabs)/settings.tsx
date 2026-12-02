import { View, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SyncStatusView } from '../../lib/sync/sync-status-view';

/** Settings tab. Sync state is visible here — never hidden. */
export default function SettingsScreen() {
  const { t } = useTranslation();
  return (
    <View>
      <Text>{t('settings:title')}</Text>
      {/* Scaffold: no sync-status query wired yet — empty outbox, never synced. */}
      <SyncStatusView pendingCount={0} failedCount={0} lastSyncedAt={null} />
    </View>
  );
}
