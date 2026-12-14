import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { syncApi } from '../../api/sync';
import { buildResolutionBody } from '../../lib/sync/conflicts';
import type { ResolveConflictResponse, SyncConflict } from '../../lib/sync/types';

/**
 * Conflict resolution UI (Phase 3).
 *
 * Shows what the server has, what the phone sent, and the
 * field-level diff — then offers keepMine / keepTheirs / merge.
 * The resolution is itself an idempotent mutation: the request
 * carries a fresh `resolutionId`, so a double-tap returns the
 * stored outcome as `duplicate` instead of applying twice — the
 * view says so instead of showing an error.
 *
 * Phase 3 — field-level merge editor (replaces the Phase 2 raw
 * JSON text field): every changed field gets a Mine / Server
 * picker, defaulting to Mine (the phone's value). "Apply merge"
 * builds the patch from the picks — one field at a time, no JSON
 * to type and no way to merge a field that did not change.
 * keepMine / keepTheirs are still one-tap whole-record actions.
 */
export interface ConflictViewProps {
  conflict: SyncConflict;
  orgId: string;
  onResolved?: (resolution: 'keepMine' | 'keepTheirs' | 'merge') => void;
}

export function ConflictView({ conflict, orgId, onResolved }: ConflictViewProps) {
  const { t } = useTranslation('sync');
  // Per-field merge picks: field -> 'mine' | 'server'. Defaults to
  // 'mine' (the phone's value) — the user flips the fields they
  // want to take from the server.
  const [picks, setPicks] = useState<Record<string, 'mine' | 'server'>>({});
  const [error, setError] = useState<string | null>(null);
  const [resolving, setResolving] = useState(false);
  const [resolvedAs, setResolvedAs] = useState<
    'keepMine' | 'keepTheirs' | 'merge' | 'duplicate' | null
  >(null);

  const pickFor = (field: string): 'mine' | 'server' => picks[field] ?? 'mine';

  const resolve = async (resolution: 'keepMine' | 'keepTheirs' | 'merge') => {
    setError(null);
    setResolving(true);
    try {
      const patch =
        resolution === 'merge'
          ? Object.fromEntries(
              conflict.changedFields.map((field) => [
                field,
                pickFor(field) === 'mine'
                  ? (conflict.clientPatch?.[field] ?? null)
                  : (conflict.serverData[field] ?? null),
              ]),
            )
          : undefined;
      const body = buildResolutionBody(resolution, patch);
      const response = (await syncApi.resolveConflict(
        conflict.mutationId,
        orgId,
        body,
      )) as unknown as ResolveConflictResponse;
      // Idempotent replay: the server already resolved this
      // conflict (same resolutionId or an earlier resolution) and
      // returns the stored outcome as `duplicate`. That is a
      // success, not an error — say so and stop offering actions.
      setResolvedAs(response.status === 'duplicate' ? 'duplicate' : resolution);
      onResolved?.(resolution);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'resolution failed');
    } finally {
      setResolving(false);
    }
  };

  return (
    <View className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
      <Text className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
        {t('conflict.title', 'Sync conflict — {{entity}}', { entity: conflict.entity })}
      </Text>
      <Text className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
        {conflict.reason}
      </Text>
      <Text className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
        {t(
          'conflict.versions',
          'Your version {{base}} — server version {{server}}',
          { base: conflict.baseVersion ?? 0, server: conflict.serverVersion },
        )}
      </Text>

      {resolvedAs === 'duplicate' ? (
        <Text className="mt-2 text-sm font-medium text-green-700 dark:text-green-400">
          {t('conflict.alreadyResolved', 'Already resolved on the server — nothing more to do')}
        </Text>
      ) : null}

      {conflict.changedFields.length > 0 ? (
        <View className="mt-2">
          <Text className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
            {t('conflict.changedFields', 'Changed fields — pick yours or the server’s per field')}
          </Text>
          {conflict.changedFields.map((field) => (
            <View key={field} className="mt-2">
              <Text className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
                {field}
              </Text>
              <Text className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
                {t('conflict.mine', 'Yours')}: {JSON.stringify(conflict.clientPatch?.[field] ?? null)}
              </Text>
              <Text className="text-sm text-neutral-600 dark:text-neutral-400">
                {t('conflict.server', 'Server')}: {JSON.stringify(conflict.serverData[field] ?? null)}
              </Text>
              <View className="mt-1 flex-row">
                <Text
                  className={
                    pickFor(field) === 'mine'
                      ? 'text-sm font-medium text-blue-600 dark:text-blue-400'
                      : 'text-sm text-neutral-500 dark:text-neutral-400'
                  }
                  onPress={() => setPicks((p) => ({ ...p, [field]: 'mine' }))}
                >
                  {t('conflict.keepMineField', 'Keep mine')}
                </Text>
                <Text
                  className={
                    pickFor(field) === 'server'
                      ? 'ml-4 text-sm font-medium text-blue-600 dark:text-blue-400'
                      : 'ml-4 text-sm text-neutral-500 dark:text-neutral-400'
                  }
                  onPress={() => setPicks((p) => ({ ...p, [field]: 'server' }))}
                >
                  {t('conflict.keepServerField', 'Take server')}
                </Text>
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {resolvedAs === null ? (
        <View className="mt-3">
          <Text
            className="text-sm font-medium text-blue-600 dark:text-blue-400"
            onPress={() => void resolve('keepMine')}
          >
            {resolving ? t('conflict.resolving', 'Resolving…') : t('conflict.keepMine', 'Keep mine')}
          </Text>
          <Text
            className="mt-2 text-sm font-medium text-blue-600 dark:text-blue-400"
            onPress={() => void resolve('keepTheirs')}
          >
            {t('conflict.keepTheirs', 'Keep server version')}
          </Text>
          <Text
            className="mt-2 text-sm font-medium text-blue-600 dark:text-blue-400"
            onPress={() => void resolve('merge')}
          >
            {t('conflict.mergeApply', 'Apply merge (your picks above)')}
          </Text>
        </View>
      ) : null}

      {error ? (
        <Text className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</Text>
      ) : null}
    </View>
  );
}

export default ConflictView;
