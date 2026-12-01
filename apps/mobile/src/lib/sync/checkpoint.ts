import { and, eq } from 'drizzle-orm';
import { getDb } from '../db/client';
import {
  customerPayments,
  items,
  parties,
  salesInvoices,
  salesOrders,
  stockMovements,
  syncState,
} from '../db/schema';
import { getOutboxCounts } from '../db/outbox';
import { syncApi } from '../../api/sync';
import type { PullResponse, SyncChange } from './types';

/**
 * Checkpoint / delta pull (fallback path, no PowerSync).
 * Checkpoint is opaque and monotonic. Advance it ONLY after the
 * pulled changes are durably applied in the same local transaction.
 * Never advance it while the upload queue is non-empty.
 * 410 Gone means the checkpoint expired — bootstrap from scratch
 * (Phase 2 endpoint; until then the phone must show the resync
 * prompt and NOT wipe local data on its own).
 */
export async function getCheckpoint(
  tenantId: string,
  userId: string,
  deviceId: string,
): Promise<string | null> {
  const [row] = await getDb()
    .select({ lastCheckpoint: syncState.lastCheckpoint })
    .from(syncState)
    .where(
      and(
        eq(syncState.tenantId, tenantId),
        eq(syncState.userId, userId),
        eq(syncState.deviceId, deviceId),
      ),
    )
    .limit(1);
  return row?.lastCheckpoint ?? null;
}

export class CheckpointExpiredError extends Error {
  constructor() {
    super('CHECKPOINT_EXPIRED');
    this.name = 'CheckpointExpiredError';
  }
}

export class OutboxNotEmptyError extends Error {
  constructor(pending: number) {
    super(`OUTBOX_NOT_EMPTY: ${pending} mutation(s) still pending — drain first`);
    this.name = 'OutboxNotEmptyError';
  }
}

/**
 * Apply one pulled change to the local tables. Upserts carry the
 * server row (or, for a capture, the capture payload); deletes drop
 * the row. Unknown entities are skipped, never crash the pull.
 */
async function applyChange(
  tx: Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0],
  change: SyncChange,
  tenantId: string,
  nowIso: string,
): Promise<void> {
  const data = (change.data ?? {}) as Record<string, unknown>;
  const id = change.id;
  if (change.op === 'delete') {
    switch (change.entity) {
      case 'item':
        await tx.delete(items).where(eq(items.id, id));
        return;
      case 'party':
        await tx.delete(parties).where(eq(parties.id, id));
        return;
      case 'sales_order':
        await tx.delete(salesOrders).where(eq(salesOrders.id, id));
        return;
      case 'sales_invoice':
        await tx.delete(salesInvoices).where(eq(salesInvoices.id, id));
        return;
      case 'customer_payment':
        await tx.delete(customerPayments).where(eq(customerPayments.id, id));
        return;
      case 'stock_movement':
        await tx.delete(stockMovements).where(eq(stockMovements.id, id));
        return;
      default:
        return;
    }
  }
  const version = change.version;
  const name = typeof data['name'] === 'string' ? data['name'] : undefined;
  const status =
    typeof data['status'] === 'string' ? data['status'] : undefined;
  switch (change.entity) {
    case 'item':
      await tx
        .insert(items)
        .values({
          id,
          lastSyncedAt: nowIso,
          name: name ?? id,
          syncStatus: 'synced',
          tenantId,
          version,
        })
        .onConflictDoUpdate({
          target: items.id,
          set: {
            lastSyncedAt: nowIso,
            name: name ?? id,
            syncStatus: 'synced',
            version,
          },
        });
      return;
    case 'party':
      await tx
        .insert(parties)
        .values({
          id,
          lastSyncedAt: nowIso,
          name: name ?? id,
          syncStatus: 'synced',
          tenantId,
          version,
        })
        .onConflictDoUpdate({
          target: parties.id,
          set: {
            lastSyncedAt: nowIso,
            name: name ?? id,
            syncStatus: 'synced',
            version,
          },
        });
      return;
    case 'sales_order':
      await tx
        .insert(salesOrders)
        .values({
          id,
          lastSyncedAt: nowIso,
          number: typeof data['number'] === 'string' ? data['number'] : null,
          partyId: typeof data['partyId'] === 'string' ? data['partyId'] : null,
          status: status ?? 'DRAFT',
          syncStatus: 'synced',
          tenantId,
          totalAmount:
            typeof data['totalAmount'] === 'string' ? data['totalAmount'] : null,
          version,
        })
        .onConflictDoUpdate({
          target: salesOrders.id,
          set: {
            lastSyncedAt: nowIso,
            status: status ?? 'DRAFT',
            syncStatus: 'synced',
            version,
          },
        });
      return;
    case 'sales_invoice':
      await tx
        .insert(salesInvoices)
        .values({
          id,
          lastSyncedAt: nowIso,
          number: typeof data['number'] === 'string' ? data['number'] : null,
          partyId: typeof data['partyId'] === 'string' ? data['partyId'] : null,
          salesOrderId:
            typeof data['salesOrderId'] === 'string' ? data['salesOrderId'] : null,
          status: status ?? 'DRAFT',
          syncStatus: 'synced',
          tenantId,
          totalAmount:
            typeof data['totalAmount'] === 'string' ? data['totalAmount'] : null,
          version,
        })
        .onConflictDoUpdate({
          target: salesInvoices.id,
          set: {
            lastSyncedAt: nowIso,
            status: status ?? 'DRAFT',
            syncStatus: 'synced',
            version,
          },
        });
      return;
    case 'customer_payment':
      await tx
        .insert(customerPayments)
        .values({
          amountMinor:
            typeof data['amountMinor'] === 'string' ? data['amountMinor'] : null,
          expiresAt:
            typeof data['expiresAt'] === 'string' ? data['expiresAt'] : null,
          id,
          lastSyncedAt: nowIso,
          method: typeof data['method'] === 'string' ? data['method'] : null,
          number: typeof data['number'] === 'string' ? data['number'] : null,
          partyId: typeof data['partyId'] === 'string' ? data['partyId'] : null,
          salesInvoiceId:
            typeof data['salesInvoiceId'] === 'string'
              ? data['salesInvoiceId']
              : null,
          status: status ?? 'PENDING',
          syncStatus: 'synced',
          tenantId,
          version,
        })
        .onConflictDoUpdate({
          target: customerPayments.id,
          set: {
            lastSyncedAt: nowIso,
            status: status ?? 'PENDING',
            syncStatus: 'synced',
            version,
          },
        });
      return;
    case 'stock_movement':
      await tx
        .insert(stockMovements)
        .values({
          id,
          lastSyncedAt: nowIso,
          sourceId: typeof data['sourceId'] === 'string' ? data['sourceId'] : null,
          sourceType:
            typeof data['sourceType'] === 'string' ? data['sourceType'] : null,
          status: status ?? 'CAPTURED',
          syncStatus: 'synced',
          tenantId,
          type: typeof data['type'] === 'string' ? data['type'] : 'sale',
          version,
        })
        .onConflictDoUpdate({
          target: stockMovements.id,
          set: {
            lastSyncedAt: nowIso,
            status: status ?? 'CAPTURED',
            syncStatus: 'synced',
            version,
          },
        });
      return;
    default:
      return;
  }
}

export async function pullSince(
  tenantId: string,
  userId: string,
  deviceId: string,
): Promise<PullResponse> {
  // Push before pull, then never advance the checkpoint while the
  // upload queue is non-empty.
  const outbox = await getOutboxCounts();
  if (outbox.pending > 0) throw new OutboxNotEmptyError(outbox.pending);

  const checkpoint = await getCheckpoint(tenantId, userId, deviceId);
  const response = (await syncApi.pull(checkpoint, 500, deviceId, tenantId)) as unknown as PullResponse;
  if ((response as unknown as { error?: string }).error === 'checkpoint_expired') {
    throw new CheckpointExpiredError();
  }

  // Apply changes + advance the checkpoint atomically, in one local
  // Drizzle transaction. A crash mid-apply re-pulls from the old
  // checkpoint — never a half-applied page.
  const nowIso = new Date().toISOString();
  const db = getDb();
  await db.transaction(async (tx) => {
    for (const change of response.changes) {
      await applyChange(tx, change, tenantId, nowIso);
    }
    await tx
      .insert(syncState)
      .values({
        deviceId,
        lastCheckpoint: response.checkpoint,
        lastSyncAt: nowIso,
        schemaVersion: 1,
        tenantId,
        userId,
      })
      .onConflictDoUpdate({
        target: [syncState.tenantId, syncState.userId, syncState.deviceId],
        set: { lastCheckpoint: response.checkpoint, lastSyncAt: nowIso },
      });
  });
  return response;
}
