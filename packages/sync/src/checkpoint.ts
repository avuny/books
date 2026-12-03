import { and, eq } from 'drizzle-orm';
import { getDb, getSyncApi, getSyncTables } from './host.js';
import {
  customerPayments,
  itemCategories,
  items,
  parties,
  salesInvoices,
  salesOrders,
  stockMovementLines,
  stockMovements,
  unitCollections,
  units,
  warehouseLocations,
  warehouses,
} from './schema.js';
import { getOutboxCounts } from './outbox.js';

import type { PullResponse, SyncChange } from './types.js';

/** The injected `sync_state` table (host-supplied, see host.ts). */
function syncStateTable() {
  return getSyncTables().syncState;
}

/**
 * Checkpoint / delta pull (fallback path, no PowerSync).
 * Checkpoint is opaque and monotonic. Advance it ONLY after the
 * pulled changes are durably applied in the same local transaction.
 * Never advance it while the upload queue is non-empty.
 * 410 Gone means the checkpoint expired — bootstrap from scratch
 * (Phase 2 endpoint; until then the phone must show the resync
 * prompt and NOT wipe local data on its own).
 *
 * Ownership: this file applies server changes, but it does NOT
 * decide WHEN it may run. Only one sync engine owns inbound apply
 * at a time — see src/lib/sync/engine.ts (`assertApplyOwner`).
 * Every apply entry point (pullSince via promotion.pullOrBootstrap,
 * replaceLocalStore via promotion or an engine switch) must go
 * through that guard. Do not call pullSince / replaceLocalStore
 * directly from a screen or a feature module.
 */
export async function getCheckpoint(
  tenantId: string,
  userId: string,
  deviceId: string,
): Promise<string | null> {
  const [row] = await getDb()
    .select({ lastCheckpoint: syncStateTable().lastCheckpoint })
    .from(syncStateTable())
    .where(
      and(
        eq(syncStateTable().tenantId, tenantId),
        eq(syncStateTable().userId, userId),
        eq(syncStateTable().deviceId, deviceId),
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

type SyncApplyTx = Parameters<
  Parameters<ReturnType<typeof getDb>['transaction']>[0]
>[0];

/** A field the server payload carries, or undefined when absent. */
function str(data: Record<string, unknown>, key: string): string | undefined {
  const value = data[key];
  return typeof value === 'string' ? value : undefined;
}

function has(data: Record<string, unknown>, key: string): boolean {
  return data[key] !== undefined && data[key] !== null;
}

/** Server boolean (true/false) → sqlite 1/0, or undefined when absent. */
function bool01(data: Record<string, unknown>, key: string): 1 | 0 | undefined {
  const value = data[key];
  if (value === true) return 1;
  if (value === false) return 0;
  return undefined;
}

/**
 * Tables that hold the phone's copy of SERVER data. Bootstrap wipes
 * exactly these (synced rows only) — never `outbox`,
 * `attachmentUploads`, or `syncState` (see replaceLocalStore).
 * Exported so the contract test can pin the wipe set.
 */
export const serverSyncTables = [
  items,
  parties,
  itemCategories,
  units,
  unitCollections,
  warehouses,
  warehouseLocations,
  salesOrders,
  salesInvoices,
  customerPayments,
  stockMovements,
] as const;

/**
 * Apply one pulled change to the local tables.
 *
 * Source of truth for what the server can emit: the `SyncChange`
 * contract (`SYNC_ENTITIES` in @avuny/contracts/sync) and the
 * server's `toSyncChangeDto` (apps/server/src/api/modules/sync/
 * sync.mapper.ts), which passes the change_log payload through
 * verbatim. The payload is therefore either a full domain DTO
 * (sales_order create/update, promoted invoice/payment/stock
 * movement) or a client capture patch plus `_captureId` /
 * `_captureStatus` (capture replay) — the mapping below accepts
 * both shapes and reads each field from whichever key carries it.
 *
 * Full-field rule (Phase 3): EVERY column the mobile row models is
 * refreshed on conflict-update — the old code refreshed only
 * status/version, so `number`, `partyId`, `totalAmount`,
 * `salesOrderId`, `method`, `amountMinor`, `expiresAt`, `sourceId`,
 * `sourceType`, `type` (and item `name` / party `name`) went stale
 * on update. The update set is built from the keys the payload
 * actually carries: a field ABSENT from the payload keeps its
 * existing value instead of being nulled. That matters because the
 * two payload shapes carry different fields — a capture patch has
 * no `number`/`totalAmount` (assigned server-side at promotion),
 * a posted DTO has no `amountMinor` (its `amount` is a decimal
 * string, NOT minor units — never write it into `amountMinor`),
 * and neither shape carries `expiresAt` (the phone's own capture
 * row is authoritative for the 72h expiry). Insert still fills
 * absent fields with null/defaults.
 *
 * Deliberately NOT mirrored: the DTOs carry more than the phone
 * stores (order/invoice/payment lines, party roles/emails/
 * addresses, item prices, journal ids). Those live server-side;
 * the phone mirrors the fields its offline UI needs. The contract
 * test pins the mirrored field set per entity — extend the test
 * when a new column is added, do not silently widen applyChange.
 *
 * Deletes drop the row (and a movement's lines). Unknown entities
 * are skipped, never crash the pull.
 *
 * Relationships / FKs: the sqlite schema has NO foreign keys
 * (verified in schema.ts), so apply order cannot violate one.
 * Changes arrive in server change_id order, which is
 * chronological — parents (party/item) are created before the
 * documents that reference them. IF FKs are ever added, apply
 * order must become parents-first on insert and children-first
 * on delete; the delete path below already deletes lines before
 * their movement.
 */
export async function applyChange(
  tx: SyncApplyTx,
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
      case 'item_categories':
        await tx.delete(itemCategories).where(eq(itemCategories.id, id));
        return;
      case 'units':
        await tx.delete(units).where(eq(units.id, id));
        return;
      case 'unit_collections':
        await tx.delete(unitCollections).where(eq(unitCollections.id, id));
        return;
      case 'warehouses':
        await tx.delete(warehouses).where(eq(warehouses.id, id));
        return;
      case 'warehouse_locations':
        await tx.delete(warehouseLocations).where(eq(warehouseLocations.id, id));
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
        await tx
          .delete(stockMovementLines)
          .where(eq(stockMovementLines.movementId, id));
        await tx.delete(stockMovements).where(eq(stockMovements.id, id));
        return;
      default:
        return;
    }
  }
  const version = change.version;
  const status =
    typeof data['status'] === 'string' ? data['status'] : undefined;
  const updatedAt = str(data, 'updatedAt');
  switch (change.entity) {
    case 'item': {
      // Server DTO: { id, name, sku, isActive, ..., updatedAt }.
      // No server writer emits item changes today (see the contract
      // test) — the mapping is pinned so the first writer does not
      // silently drop fields.
      const insertValues = {
        id,
        lastSyncedAt: nowIso,
        name: str(data, 'name') ?? id,
        sku: str(data, 'sku') ?? null,
        isActive: bool01(data, 'isActive') ?? 1,
        syncStatus: 'synced',
        tenantId,
        updatedAt: updatedAt ?? null,
        version,
      };
      const updateSet: Partial<typeof insertValues> = {
        lastSyncedAt: nowIso,
        syncStatus: 'synced',
        version,
      };
      if (has(data, 'name')) updateSet.name = insertValues.name;
      if (has(data, 'sku')) updateSet.sku = insertValues.sku;
      if (has(data, 'isActive')) updateSet.isActive = insertValues.isActive;
      if (has(data, 'updatedAt')) updateSet.updatedAt = insertValues.updatedAt;
      await tx
        .insert(items)
        .values(insertValues)
        .onConflictDoUpdate({ target: items.id, set: updateSet });
      return;
    }
    case 'party': {
      // Server DTO: { id, displayName, partyType, ..., updatedAt }.
      // It has NO `name` field — the old apply read `data.name`,
      // which the server never sends, so every party landed as its
      // id. Same "no writer yet" note as item.
      const insertValues = {
        id,
        lastSyncedAt: nowIso,
        name: str(data, 'displayName') ?? str(data, 'name') ?? id,
        partyType: str(data, 'partyType') ?? null,
        syncStatus: 'synced',
        tenantId,
        updatedAt: updatedAt ?? null,
        version,
      };
      const updateSet: Partial<typeof insertValues> = {
        lastSyncedAt: nowIso,
        syncStatus: 'synced',
        version,
      };
      if (has(data, 'displayName') || has(data, 'name'))
        updateSet.name = insertValues.name;
      if (has(data, 'partyType')) updateSet.partyType = insertValues.partyType;
      if (has(data, 'updatedAt')) updateSet.updatedAt = insertValues.updatedAt;
      await tx
        .insert(parties)
        .values(insertValues)
        .onConflictDoUpdate({ target: parties.id, set: updateSet });
      return;
    }
    case 'item_categories': {
      // Not in SYNC_ENTITIES today (no server writer) — dormant
      // mapping, same shape as item/party, so a future feed entry
      // lands instead of being dropped.
      const insertValues = {
        id,
        lastSyncedAt: nowIso,
        name: str(data, 'name') ?? str(data, 'displayName') ?? id,
        syncStatus: 'synced',
        tenantId,
        updatedAt: updatedAt ?? null,
        version,
      };
      const updateSet: Partial<typeof insertValues> = {
        lastSyncedAt: nowIso,
        syncStatus: 'synced',
        version,
      };
      if (has(data, 'name') || has(data, 'displayName'))
        updateSet.name = insertValues.name;
      if (has(data, 'updatedAt')) updateSet.updatedAt = insertValues.updatedAt;
      await tx
        .insert(itemCategories)
        .values(insertValues)
        .onConflictDoUpdate({ target: itemCategories.id, set: updateSet });
      return;
    }
    case 'units': {
      const insertValues = {
        id,
        lastSyncedAt: nowIso,
        name: str(data, 'name') ?? str(data, 'displayName') ?? id,
        symbol: str(data, 'symbol') ?? null,
        syncStatus: 'synced',
        tenantId,
        updatedAt: updatedAt ?? null,
        version,
      };
      const updateSet: Partial<typeof insertValues> = {
        lastSyncedAt: nowIso,
        syncStatus: 'synced',
        version,
      };
      if (has(data, 'name') || has(data, 'displayName'))
        updateSet.name = insertValues.name;
      if (has(data, 'symbol')) updateSet.symbol = insertValues.symbol;
      if (has(data, 'updatedAt')) updateSet.updatedAt = insertValues.updatedAt;
      await tx
        .insert(units)
        .values(insertValues)
        .onConflictDoUpdate({ target: units.id, set: updateSet });
      return;
    }
    case 'unit_collections': {
      const insertValues = {
        id,
        lastSyncedAt: nowIso,
        name: str(data, 'name') ?? str(data, 'displayName') ?? id,
        syncStatus: 'synced',
        tenantId,
        updatedAt: updatedAt ?? null,
        version,
      };
      const updateSet: Partial<typeof insertValues> = {
        lastSyncedAt: nowIso,
        syncStatus: 'synced',
        version,
      };
      if (has(data, 'name') || has(data, 'displayName'))
        updateSet.name = insertValues.name;
      if (has(data, 'updatedAt')) updateSet.updatedAt = insertValues.updatedAt;
      await tx
        .insert(unitCollections)
        .values(insertValues)
        .onConflictDoUpdate({ target: unitCollections.id, set: updateSet });
      return;
    }
    case 'warehouses': {
      const insertValues = {
        id,
        lastSyncedAt: nowIso,
        name: str(data, 'name') ?? str(data, 'displayName') ?? id,
        syncStatus: 'synced',
        tenantId,
        updatedAt: updatedAt ?? null,
        version,
      };
      const updateSet: Partial<typeof insertValues> = {
        lastSyncedAt: nowIso,
        syncStatus: 'synced',
        version,
      };
      if (has(data, 'name') || has(data, 'displayName'))
        updateSet.name = insertValues.name;
      if (has(data, 'updatedAt')) updateSet.updatedAt = insertValues.updatedAt;
      await tx
        .insert(warehouses)
        .values(insertValues)
        .onConflictDoUpdate({ target: warehouses.id, set: updateSet });
      return;
    }
    case 'warehouse_locations': {
      const insertValues = {
        id,
        lastSyncedAt: nowIso,
        warehouseId: str(data, 'warehouseId') ?? '',
        name: str(data, 'name') ?? str(data, 'displayName') ?? id,
        code: str(data, 'code') ?? null,
        syncStatus: 'synced',
        tenantId,
        updatedAt: updatedAt ?? null,
        version,
      };
      const updateSet: Partial<typeof insertValues> = {
        lastSyncedAt: nowIso,
        syncStatus: 'synced',
        version,
      };
      if (has(data, 'warehouseId')) updateSet.warehouseId = insertValues.warehouseId;
      if (has(data, 'name') || has(data, 'displayName'))
        updateSet.name = insertValues.name;
      if (has(data, 'code')) updateSet.code = insertValues.code;
      if (has(data, 'updatedAt')) updateSet.updatedAt = insertValues.updatedAt;
      await tx
        .insert(warehouseLocations)
        .values(insertValues)
        .onConflictDoUpdate({ target: warehouseLocations.id, set: updateSet });
      return;
    }
    case 'sales_order': {
      // DTO: { number, partyId, status, totalAmount, updatedAt, ... }.
      const insertValues = {
        id,
        lastSyncedAt: nowIso,
        number: str(data, 'number') ?? null,
        partyId: str(data, 'partyId') ?? null,
        status: status ?? 'DRAFT',
        syncStatus: 'synced',
        tenantId,
        totalAmount: str(data, 'totalAmount') ?? str(data, 'total') ?? null,
        updatedAt: updatedAt ?? null,
        version,
      };
      const updateSet: Partial<typeof insertValues> = {
        lastSyncedAt: nowIso,
        syncStatus: 'synced',
        version,
      };
      if (has(data, 'number')) updateSet.number = insertValues.number;
      if (has(data, 'partyId')) updateSet.partyId = insertValues.partyId;
      if (has(data, 'status')) updateSet.status = insertValues.status;
      if (has(data, 'totalAmount') || has(data, 'total'))
        updateSet.totalAmount = insertValues.totalAmount;
      if (has(data, 'updatedAt')) updateSet.updatedAt = insertValues.updatedAt;
      await tx
        .insert(salesOrders)
        .values(insertValues)
        .onConflictDoUpdate({ target: salesOrders.id, set: updateSet });
      return;
    }
    case 'sales_invoice': {
      // Promoted DTO: { number, partyId, salesOrderId, status,
      // total, updatedAt, ... }. Capture patch: { salesOrderId,
      // partyId, ... } — no number/total yet (assigned at
      // promotion), so those keep their existing values on update.
      const insertValues = {
        id,
        lastSyncedAt: nowIso,
        number: str(data, 'number') ?? null,
        partyId: str(data, 'partyId') ?? null,
        salesOrderId: str(data, 'salesOrderId') ?? null,
        status: status ?? 'DRAFT',
        syncStatus: 'synced',
        tenantId,
        totalAmount: str(data, 'totalAmount') ?? str(data, 'total') ?? null,
        updatedAt: updatedAt ?? null,
        version,
      };
      const updateSet: Partial<typeof insertValues> = {
        lastSyncedAt: nowIso,
        syncStatus: 'synced',
        version,
      };
      if (has(data, 'number')) updateSet.number = insertValues.number;
      if (has(data, 'partyId')) updateSet.partyId = insertValues.partyId;
      if (has(data, 'salesOrderId')) updateSet.salesOrderId = insertValues.salesOrderId;
      if (has(data, 'status')) updateSet.status = insertValues.status;
      if (has(data, 'totalAmount') || has(data, 'total'))
        updateSet.totalAmount = insertValues.totalAmount;
      if (has(data, 'updatedAt')) updateSet.updatedAt = insertValues.updatedAt;
      await tx
        .insert(salesInvoices)
        .values(insertValues)
        .onConflictDoUpdate({ target: salesInvoices.id, set: updateSet });
      return;
    }
    case 'customer_payment': {
      // Capture patch: { partyId, salesInvoiceId, method,
      // amountMinor, ... }. Promoted DTO: { number, partyId,
      // method, amount (decimal string — NOT minor units),
      // status, updatedAt, ... }. `expiresAt` comes from neither
      // shape — the phone's own capture row owns the 72h expiry.
      const insertValues = {
        amountMinor: str(data, 'amountMinor') ?? null,
        expiresAt: str(data, 'expiresAt') ?? null,
        id,
        lastSyncedAt: nowIso,
        method: str(data, 'method') ?? null,
        number: str(data, 'number') ?? null,
        partyId: str(data, 'partyId') ?? null,
        salesInvoiceId: str(data, 'salesInvoiceId') ?? null,
        status: status ?? 'PENDING',
        syncStatus: 'synced',
        tenantId,
        updatedAt: updatedAt ?? null,
        version,
      };
      const updateSet: Partial<typeof insertValues> = {
        lastSyncedAt: nowIso,
        syncStatus: 'synced',
        version,
      };
      if (has(data, 'amountMinor')) updateSet.amountMinor = insertValues.amountMinor;
      if (has(data, 'expiresAt')) updateSet.expiresAt = insertValues.expiresAt;
      if (has(data, 'method')) updateSet.method = insertValues.method;
      if (has(data, 'number')) updateSet.number = insertValues.number;
      if (has(data, 'partyId')) updateSet.partyId = insertValues.partyId;
      if (has(data, 'salesInvoiceId'))
        updateSet.salesInvoiceId = insertValues.salesInvoiceId;
      if (has(data, 'status')) updateSet.status = insertValues.status;
      if (has(data, 'updatedAt')) updateSet.updatedAt = insertValues.updatedAt;
      await tx
        .insert(customerPayments)
        .values(insertValues)
        .onConflictDoUpdate({ target: customerPayments.id, set: updateSet });
      return;
    }
    case 'stock_movement': {
      // Promoted DTO: { type, postedAt, sourceType, sourceId,
      // lines, ... } — no `status` field. Capture patch: { type,
      // sourceType, sourceId, lines, ... } plus `_captureStatus`
      // ('CAPTURED' on replay, 'PROMOTED' on promotion).
      const insertValues = {
        id,
        lastSyncedAt: nowIso,
        sourceId: str(data, 'sourceId') ?? null,
        sourceType: str(data, 'sourceType') ?? null,
        status: status ?? str(data, '_captureStatus') ?? 'CAPTURED',
        postedAt: str(data, 'postedAt') ?? null,
        syncStatus: 'synced',
        tenantId,
        type: str(data, 'type') ?? 'sale',
        updatedAt: updatedAt ?? null,
        version,
      };
      const updateSet: Partial<typeof insertValues> = {
        lastSyncedAt: nowIso,
        syncStatus: 'synced',
        version,
      };
      if (has(data, 'sourceId')) updateSet.sourceId = insertValues.sourceId;
      if (has(data, 'sourceType')) updateSet.sourceType = insertValues.sourceType;
      if (has(data, 'status') || has(data, '_captureStatus'))
        updateSet.status = insertValues.status;
      if (has(data, 'postedAt')) updateSet.postedAt = insertValues.postedAt;
      if (has(data, 'type')) updateSet.type = insertValues.type;
      if (has(data, 'updatedAt')) updateSet.updatedAt = insertValues.updatedAt;
      await tx
        .insert(stockMovements)
        .values(insertValues)
        .onConflictDoUpdate({ target: stockMovements.id, set: updateSet });
      // Lines are stored, not dropped (schema.ts decision). A
      // payload that carries `lines` replaces the movement's lines
      // wholesale; a payload without `lines` leaves them alone.
      if (Array.isArray(data['lines'])) {
        await tx
          .delete(stockMovementLines)
          .where(eq(stockMovementLines.movementId, id));
        const lines = data['lines'] as Record<string, unknown>[];
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i] as Record<string, unknown>;
          const itemId = str(line, 'itemId');
          const quantity = str(line, 'quantity');
          if (!itemId || !quantity) continue;
          // Capture lines have no id/lineNo; the DTO lines do.
          // Synthetic id is deterministic and can never collide
          // with a server uuid (it contains ':').
          await tx.insert(stockMovementLines).values({
            id: str(line, 'id') ?? `${id}:${i}`,
            movementId: id,
            lineNo:
              typeof line['lineNo'] === 'number' ? line['lineNo'] : i,
            itemId,
            batchId: str(line, 'batchId') ?? null,
            fromLocationId: str(line, 'fromLocationId') ?? null,
            toLocationId: str(line, 'toLocationId') ?? null,
            quantity,
            tenantId,
          });
        }
      }
      return;
    }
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
  const response = (await getSyncApi().pull(checkpoint, 500, deviceId, tenantId)) as unknown as PullResponse;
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
      .insert(syncStateTable())
      .values({
        deviceId,
        lastCheckpoint: response.checkpoint,
        lastSyncAt: nowIso,
        schemaVersion: 1,
        tenantId,
        userId,
      })
      .onConflictDoUpdate({
        target: [syncStateTable().tenantId, syncStateTable().userId, syncStateTable().deviceId],
        set: { lastCheckpoint: response.checkpoint, lastSyncAt: nowIso },
      });
  });
  return response;
}

/**
 * Bootstrap replace — THE single helper that wipes and re-applies
 * the local copy of server data. Phase 3 moved the transaction IN
 * here: previously `bootstrapDevice` returned the snapshot and the
 * CALLER was responsible for applying it in one transaction, which
 * could be forgotten (a partial wipe loses data). Callers
 * (promotion.pullOrBootstrap, engine.switchEngine) must use this
 * and nothing else for a bootstrap replace.
 *
 * One local transaction: wipe synced server rows → apply every
 * change → advance the checkpoint. A crash anywhere re-runs the
 * bootstrap from the old checkpoint — never a half-replaced store.
 *
 * What it replaces — server data ONLY:
 * - every `serverSyncTables` row with syncStatus 'synced', plus ALL
 *   stock_movement_lines (lines are only ever written by
 *   applyChange from server changes — local capture code never
 *   writes them, so no local work is lost);
 * - the syncState checkpoint for this scope.
 * What it NEVER touches: `outbox` (pending mutations still owed
 * to the server), capture rows (any server-table row with
 * syncStatus 'pending'/'failed' — an offline capture not yet
 * drained/promoted), or `attachmentUploads` (the durable upload
 * queue). The caller must drain the outbox BEFORE bootstrapping
 * where connectivity allows; the wipe itself never deletes it.
 */
export async function replaceLocalStore(
  changes: SyncChange[],
  checkpoint: string,
  tenantId: string,
  userId: string,
  deviceId: string,
): Promise<void> {
  const nowIso = new Date().toISOString();
  const db = getDb();
  await db.transaction(async (tx) => {
    // Lines first (children before parents, for the day FKs exist).
    await tx.delete(stockMovementLines);
    for (const table of serverSyncTables) {
      await tx
        .delete(table)
        .where(eq(table.syncStatus, 'synced'));
    }
    for (const change of changes) {
      await applyChange(tx, change, tenantId, nowIso);
    }
    await tx
      .insert(syncStateTable())
      .values({
        deviceId,
        lastCheckpoint: checkpoint,
        lastSyncAt: nowIso,
        schemaVersion: 1,
        tenantId,
        userId,
      })
      .onConflictDoUpdate({
        target: [syncStateTable().tenantId, syncStateTable().userId, syncStateTable().deviceId],
        set: { lastCheckpoint: checkpoint, lastSyncAt: nowIso },
      });
  });
}
