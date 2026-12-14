import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { PromotionUiStatus } from '@avuny/sync';

/**
 * Sync status view — the CANONICAL one (Phase 3).
 *
 * Reconciliation note: Phase 1 added a second copy at
 * `features/sync/sync-status-view.tsx` (its header claimed no
 * sync-status-view existed on the scaffold — wrong: this file
 * existed in `lib/sync/` all along). Phase 2 makes THIS file the
 * only implementation (same props as the Phase 1 copy, plus
 * promotion counts) and turns the features copy into a re-export
 * shim, so imports from either path render the same view.
 *
 * Props-driven on purpose: it renders whatever the caller measured
 * (outbox counts + last sync time) and owns no store. Promotion
 * status is shown per capture state: pending (CAPTURED — not paid /
 * not posted), promoting (PROMOTING — a promote holds the lease
 * right now, shown as "posting…" never as posted), posted
 * (PROMOTED — with its document number), failed (FAILED — with
 * the server reason), expired (72h payment promise lapsed). A
 * pending payment is shown as "Pending payment — not paid yet",
 * never as Paid. Phase 3 adds the stale-lease row (a promote
 * that crashed mid-saga — recoverable via onRecoverStale), the
 * unconfirmed-attachments row (uploads the server never linked),
 * and the last reconciliation run.
 */
export interface SyncStatusViewProps {
  /** Outbox entries still waiting to sync. */
  pendingCount: number;
  /** Outbox entries the server rejected (with a visible reason). */
  failedCount: number;
  /** Pending offline payment captures (subset of pendingCount, shown separately). */
  pendingPaymentCount?: number;
  /** Captures promoted to posted documents since the last sync. */
  promotedCount?: number;
  /** Captures whose promotion failed (subset of failedCount, shown separately). */
  failedPromotionCount?: number;
  /** Captures with a promote in flight right now (PROMOTING — the lease is held). */
  promotingCount?: number;
  /** Captures stuck PROMOTING past their lease (recoverable, not failed). */
  stalePromotingCount?: number;
  /** Attachments presigned + uploaded but never confirmed (orphaned uploads). */
  unconfirmedAttachmentCount?: number;
  /** ISO datetime of the last successful pull, or null if never synced. */
  lastSyncedAt: string | null;
  /** ISO datetime of the last reconciliation run, or null if never run. */
  lastReconciliationAt?: string | null;
  /** Hash-chained audit log verdict from GET /sync/health (false = the chain is broken, needs a human). */
  auditChainOk?: boolean | null;
  /** Last failed reason, when failedCount > 0. */
  lastFailureReason?: string | null;
  onRetry?: () => void;
  /** Promote the pending captures now (POST /sync/captures/:id/promote per capture). */
  onPromote?: () => void;
  /** Recover stale promotion leases (POST /sync/captures/:id/recover per capture). */
  onRecoverStale?: () => void;
}

export function SyncStatusView({
  pendingCount,
  failedCount,
  pendingPaymentCount = 0,
  promotedCount = 0,
  failedPromotionCount = 0,
  promotingCount = 0,
  stalePromotingCount = 0,
  unconfirmedAttachmentCount = 0,
  lastSyncedAt,
  lastReconciliationAt = null,
  auditChainOk = null,
  lastFailureReason,
  onRetry,
  onPromote,
  onRecoverStale,
}: SyncStatusViewProps) {
  const { t } = useTranslation('sync');
  const synced = pendingCount === 0 && failedCount === 0;

  return (
    <View className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
      <Text className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
        {t('status.title', 'Sync status')}
      </Text>

      {synced ? (
        <Text className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
          {t('status.synced', 'Synced')}
          {lastSyncedAt
            ? ` — ${t('status.lastSynced', 'last synced {{time}}', { time: lastSyncedAt })}`
            : ''}
        </Text>
      ) : (
        <Text className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
          {pendingCount > 0
            ? t('status.pendingSync', '{{count}} change(s) waiting to sync', {
                count: pendingCount,
              })
            : null}
          {pendingPaymentCount > 0
            ? ` — ${t('status.pendingPayment', '{{count}} pending payment(s) — not paid yet', { count: pendingPaymentCount })}`
            : null}
          {lastSyncedAt
            ? ` — ${t('status.lastSynced', 'last synced {{time}}', { time: lastSyncedAt })}`
            : ''}
        </Text>
      )}

      {promotedCount > 0 ? (
        <Text className="mt-1 text-sm text-green-700 dark:text-green-400">
          {t('status.promoted', '{{count}} capture(s) posted', { count: promotedCount })}
        </Text>
      ) : null}

      {promotingCount > 0 ? (
        <Text className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
          {t('status.promoting', '{{count}} capture(s) posting…', { count: promotingCount })}
        </Text>
      ) : null}

      {stalePromotingCount > 0 ? (
        <View className="mt-2">
          <Text className="text-sm font-medium text-amber-600 dark:text-amber-400">
            {t(
              'status.stalePromoting',
              '{{count}} promotion(s) stuck — the posting device stopped mid-way',
              { count: stalePromotingCount },
            )}
          </Text>
          {onRecoverStale ? (
            <Text
              className="mt-1 text-sm font-medium text-blue-600 dark:text-blue-400"
              onPress={onRecoverStale}
            >
              {t('status.recoverStale', 'Recover stuck promotion(s)')}
            </Text>
          ) : null}
        </View>
      ) : null}

      {unconfirmedAttachmentCount > 0 ? (
        <Text className="mt-1 text-sm text-amber-600 dark:text-amber-400">
          {t(
            'status.unconfirmedAttachments',
            '{{count}} upload(s) not confirmed — not linked to any document yet',
            { count: unconfirmedAttachmentCount },
          )}
        </Text>
      ) : null}

      {lastReconciliationAt ? (
        <Text className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
          {t('status.lastReconciliation', 'Last drift check {{time}}', { time: lastReconciliationAt })}
        </Text>
      ) : null}

      {auditChainOk === false ? (
        <Text className="mt-1 text-sm font-medium text-red-600 dark:text-red-400">
          {t('status.auditChainBroken', 'Audit log check failed — needs attention')}
        </Text>
      ) : null}

      {failedPromotionCount > 0 ? (
        <Text className="mt-1 text-sm text-red-600 dark:text-red-400">
          {t(
            'status.promotionFailed',
            '{{count}} promotion(s) failed — not posted, see reason',
            { count: failedPromotionCount },
          )}
        </Text>
      ) : null}

      {failedCount > 0 ? (
        <View className="mt-2">
          <Text className="text-sm font-medium text-red-600 dark:text-red-400">
            {t('status.failed', '{{count}} failed — needs attention', {
              count: failedCount,
            })}
          </Text>
          {lastFailureReason ? (
            <Text className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              {lastFailureReason}
            </Text>
          ) : null}
          {onRetry ? (
            <Text
              className="mt-2 text-sm font-medium text-blue-600 dark:text-blue-400"
              onPress={onRetry}
            >
              {t('status.retry', 'Retry failed sync')}
            </Text>
          ) : null}
        </View>
      ) : null}

      {pendingCount > 0 && onPromote ? (
        <Text
          className="mt-2 text-sm font-medium text-blue-600 dark:text-blue-400"
          onPress={onPromote}
        >
          {t('status.promote', 'Post pending captures now')}
        </Text>
      ) : null}
    </View>
  );
}

export type { PromotionUiStatus };
export default SyncStatusView;
