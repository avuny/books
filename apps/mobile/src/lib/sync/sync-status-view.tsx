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
    <View className="rounded-2xl border border-border bg-card p-4">
      <Text className="text-base font-semibold text-foreground">
        {t('status.title')}
      </Text>

      {synced ? (
        <Text className="mt-1 text-sm text-muted-foreground">
          {t('status.synced')}
          {lastSyncedAt
            ? ` — ${t('status.lastSynced').replace('{time}', lastSyncedAt)}`
            : ''}
        </Text>
      ) : (
        <Text className="mt-1 text-sm text-muted-foreground">
          {pendingCount > 0
            ? t('status.pendingSync').replace('{count}', String(pendingCount))
            : null}
          {pendingPaymentCount > 0
            ? ` — ${t('status.pendingPayment').replace('{count}', String(pendingPaymentCount))}`
            : null}
          {lastSyncedAt
            ? ` — ${t('status.lastSynced').replace('{time}', lastSyncedAt)}`
            : ''}
        </Text>
      )}

      {promotedCount > 0 ? (
        <Text className="mt-1 text-sm text-success">
          {t('status.promoted').replace('{count}', String(promotedCount))}
        </Text>
      ) : null}

      {promotingCount > 0 ? (
        <Text className="mt-1 text-sm text-muted-foreground">
          {t('status.promoting').replace('{count}', String(promotingCount))}
        </Text>
      ) : null}

      {stalePromotingCount > 0 ? (
        <View className="mt-2">
          <Text className="text-sm font-medium text-warning">
            {t('status.stalePromoting').replace('{count}', String(stalePromotingCount))}
          </Text>
          {onRecoverStale ? (
            <Text
              className="mt-1 text-sm font-medium text-info"
              onPress={onRecoverStale}
            >
              {t('status.recoverStale')}
            </Text>
          ) : null}
        </View>
      ) : null}

      {unconfirmedAttachmentCount > 0 ? (
        <Text className="mt-1 text-sm text-warning">
          {t('status.unconfirmedAttachments').replace('{count}', String(unconfirmedAttachmentCount))}
        </Text>
      ) : null}

      {lastReconciliationAt ? (
        <Text className="mt-1 text-sm text-muted-foreground">
          {t('status.lastReconciliation').replace('{time}', lastReconciliationAt)}
        </Text>
      ) : null}

      {auditChainOk === false ? (
        <Text className="mt-1 text-sm font-medium text-destructive">
          {t('status.auditChainBroken')}
        </Text>
      ) : null}

      {failedPromotionCount > 0 ? (
        <Text className="mt-1 text-sm text-destructive">
          {t('status.promotionFailed').replace('{count}', String(failedPromotionCount))}
        </Text>
      ) : null}

      {failedCount > 0 ? (
        <View className="mt-2">
          <Text className="text-sm font-medium text-destructive">
            {t('status.failed').replace('{count}', String(failedCount))}
          </Text>
          {lastFailureReason ? (
            <Text className="mt-1 text-sm text-muted-foreground">
              {lastFailureReason}
            </Text>
          ) : null}
          {onRetry ? (
            <Text
              className="mt-2 text-sm font-medium text-info"
              onPress={onRetry}
            >
              {t('status.retry')}
            </Text>
          ) : null}
        </View>
      ) : null}

      {pendingCount > 0 && onPromote ? (
        <Text
          className="mt-2 text-sm font-medium text-info"
          onPress={onPromote}
        >
          {t('status.promote')}
        </Text>
      ) : null}
    </View>
  );
}

export type { PromotionUiStatus };
export default SyncStatusView;
