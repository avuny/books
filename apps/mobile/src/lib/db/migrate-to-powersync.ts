import { asc } from 'drizzle-orm';
import type { ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import type { PowerSyncSQLiteDatabase } from '@powersync/drizzle-driver';
import type { SQLiteTable } from 'drizzle-orm/sqlite-core';
import {
  attachmentUploads,
  customerPayments,
  outbox,
  salesInvoices,
  salesOrders,
  stockMovements,
  syncState,
  type Schema,
} from './schema';

/**
 * One-time migration from the expo-sqlite file (avuny-books.db) to
 * the PowerSync file (avuny-books-powersync.db) — readiness Phase 1d.
 *
 * Why this exists: the PowerSync SDK owns its file (it loads its
 * core SQLite extension into it) and there is NO supported pattern
 * for opening the same file with expo-sqlite simultaneously. So the
 * design is one file, one owner at a time: the PowerSync file IS
 * the app database when the engine is 'powersync' (see getDb() in
 * client.ts); the expo-sqlite file is used only while the engine
 * is 'checkpoint'.
 *
 * What is copied (and only this):
 * - `outbox` — ALL rows, preserving `seq` order. The outbox is
 *   engine-independent and must survive the move intact, or
 *   offline work is lost.
 * - `syncState` — ALL rows (checkpoints, last-sync markers).
 * - Pending captures — `sales_orders` / `sales_invoices` /
 *   `customer_payments` / `stock_movements` rows with
 *   `syncStatus = 'pending'`. Synced rows are NOT copied: server
 *   data is re-derived by PowerSync's own snapshot after connect,
 *   and copying it would seed stale duplicates.
 * - `attachmentUploads` — ALL rows (the durable upload queue).
 *
 * What is NOT copied, deliberately: server-synced reference rows
 * (items, parties, …) — PowerSync re-syncs them; the local
 * `__drizzle_migrations` journal — the PowerSync file's schema is
 * created by the SDK from `DrizzleAppSchema` (the same schema
 * object), not by drizzle-kit, so there is no migration-history
 * table to reconcile. NOTE: drizzle-kit `migrate()` cannot run
 * against the PowerSync Drizzle db — @powersync/drizzle-driver
 * ships no migrator. The device spike (Phase 5 live-run
 * prerequisite) must confirm `powerSyncDb.init()` creates the
 * tables the copy expects; `verifyMigration` fails loudly if a
 * target table is missing instead of assuming it.
 *
 * Safety:
 * - Re-runnable: every insert uses `onConflictDoNothing`, so a
 *   crash mid-copy followed by a re-run cannot duplicate rows.
 * - Encryption is preserved, not re-done: both handles are
 *   opened with the SAME per-device key (db-key.ts) before this
 *   module ever sees them — the expo file via `PRAGMA key`, the
 *   PowerSync file via `sqliteOptions.encryptionKey` — so copied
 *   rows land encrypted without this module knowing about keys.
 *   Never open either file without the key "just for the copy".
 * - The old file is NEVER touched by this module (read-only
 *   source). Deleting it is a separate, guarded step —
 *   `completePowerSyncMigration` — which refuses while the
 *   target outbox is non-empty, and only runs after the first
 *   successful PowerSync sync (called by the engine registry).
 * - This module takes both databases as parameters and imports
 *   nothing native, so it is unit-testable against fakes. The
 *   wiring to the real instances lives in client.ts
 *   (`ensurePowerSyncMigration`).
 *
 * TODO (Phase 5 live-run prerequisite — NOT verified): no
 * device/simulator run has proven (i) PowerSync opens
 * avuny-books-powersync.db, (ii) `powerSyncDb.init()` creates the
 * schema tables, (iii) a copied outbox row survives and drains.
 * The migration + tests here run against fakes only. Do not treat
 * this as device-verified until the spike runs.
 */

export type ExpoDrizzleDb = ExpoSQLiteDatabase<Schema>;
export type PowerSyncDrizzleDb = PowerSyncSQLiteDatabase<Schema>;

export interface TableCounts {
  outbox: number;
  syncState: number;
  salesOrders: number;
  salesInvoices: number;
  customerPayments: number;
  stockMovements: number;
  attachmentUploads: number;
}

export interface VerificationDetail {
  /** Source row count for the copied set. */
  source: number;
  /** Target row count for the copied set after the copy. */
  target: number;
  /** True when every source id/seq is present in the target. */
  idsMatch: boolean;
}

export interface VerificationReport {
  ok: boolean;
  outbox: VerificationDetail & { seqOrderPreserved: boolean };
  syncState: VerificationDetail;
  captures: VerificationDetail;
  attachmentUploads: VerificationDetail;
}

export interface MigrationReport {
  /** Rows newly inserted into the target per table (0 when already migrated). */
  copied: TableCounts;
  verified: VerificationReport;
  /** True when the target already held everything before this run. */
  alreadyMigrated: boolean;
}

export class MigrationVerificationError extends Error {
  readonly report: VerificationReport;
  constructor(report: VerificationReport) {
    super('POWERSYNC_MIGRATION_VERIFICATION_FAILED');
    this.name = 'MigrationVerificationError';
    this.report = report;
  }
}

export class CutoverBlockedError extends Error {
  readonly pendingOutbox: number;
  constructor(pendingOutbox: number) {
    super(
      `POWERSYNC_CUTOVER_BLOCKED: ${pendingOutbox} outbox entr(ies) still pending — never delete the old database while the outbox is non-empty`,
    );
    this.name = 'CutoverBlockedError';
    this.pendingOutbox = pendingOutbox;
  }
}

const COPY_CHUNK_SIZE = 100;

type AnyTable = SQLiteTable;

async function insertAll(
  targetDb: PowerSyncDrizzleDb,
  table: AnyTable,
  rows: Record<string, unknown>[],
): Promise<void> {
  for (let i = 0; i < rows.length; i += COPY_CHUNK_SIZE) {
    const chunk = rows.slice(i, i + COPY_CHUNK_SIZE);
    await targetDb.transaction(async (tx) => {
      await tx
        .insert(table as never)
        .values(chunk as never)
        .onConflictDoNothing();
    });
  }
}

function pendingCaptures<T extends { syncStatus: string }>(rows: T[]): T[] {
  return rows.filter((row) => row.syncStatus === 'pending');
}

async function readSource(
  sourceDb: ExpoDrizzleDb,
): Promise<{
  outboxRows: (typeof outbox.$inferSelect)[];
  syncStateRows: (typeof syncState.$inferSelect)[];
  pendingSalesOrders: (typeof salesOrders.$inferSelect)[];
  pendingSalesInvoices: (typeof salesInvoices.$inferSelect)[];
  pendingCustomerPayments: (typeof customerPayments.$inferSelect)[];
  pendingStockMovements: (typeof stockMovements.$inferSelect)[];
  attachmentRows: (typeof attachmentUploads.$inferSelect)[];
}> {
  const outboxRows = await sourceDb
    .select()
    .from(outbox)
    .orderBy(asc(outbox.seq));
  const syncStateRows = await sourceDb.select().from(syncState);
  const salesOrderRows = await sourceDb.select().from(salesOrders);
  const salesInvoiceRows = await sourceDb.select().from(salesInvoices);
  const customerPaymentRows = await sourceDb.select().from(customerPayments);
  const stockMovementRows = await sourceDb.select().from(stockMovements);
  const attachmentRows = await sourceDb.select().from(attachmentUploads);
  return {
    outboxRows,
    syncStateRows,
    pendingSalesOrders: pendingCaptures(salesOrderRows),
    pendingSalesInvoices: pendingCaptures(salesInvoiceRows),
    pendingCustomerPayments: pendingCaptures(customerPaymentRows),
    pendingStockMovements: pendingCaptures(stockMovementRows),
    attachmentRows,
  };
}

async function countTarget(
  targetDb: PowerSyncDrizzleDb,
): Promise<TableCounts> {
  const [outboxRows, syncStateRows, orderRows, invoiceRows, paymentRows, movementRows, attachmentRows] =
    await Promise.all([
      targetDb.select().from(outbox),
      targetDb.select().from(syncState),
      targetDb.select().from(salesOrders),
      targetDb.select().from(salesInvoices),
      targetDb.select().from(customerPayments),
      targetDb.select().from(stockMovements),
      targetDb.select().from(attachmentUploads),
    ]);
  return {
    outbox: outboxRows.length,
    syncState: syncStateRows.length,
    salesOrders: pendingCaptures(orderRows).length,
    salesInvoices: pendingCaptures(invoiceRows).length,
    customerPayments: pendingCaptures(paymentRows).length,
    stockMovements: pendingCaptures(movementRows).length,
    attachmentUploads: attachmentRows.length,
  };
}

function idsPresent(
  sourceIds: (string | number)[],
  targetIds: (string | number)[],
): boolean {
  const target = new Set(targetIds);
  return sourceIds.every((id) => target.has(id));
}

/**
 * Compare the copied sets between source and target. Reads the
 * target fresh, so it also serves as the post-copy check and as
 * the pre-cutover check. Throws nothing — the caller decides
 * whether a failed report blocks the next step.
 */
export async function verifyMigration(deps: {
  sourceDb: ExpoDrizzleDb;
  targetDb: PowerSyncDrizzleDb;
}): Promise<VerificationReport> {
  const source = await readSource(deps.sourceDb);
  const [targetOutbox, targetSyncState, targetOrders, targetInvoices, targetPayments, targetMovements, targetAttachments] =
    await Promise.all([
      deps.targetDb.select().from(outbox).orderBy(asc(outbox.seq)),
      deps.targetDb.select().from(syncState),
      deps.targetDb.select().from(salesOrders),
      deps.targetDb.select().from(salesInvoices),
      deps.targetDb.select().from(customerPayments),
      deps.targetDb.select().from(stockMovements),
      deps.targetDb.select().from(attachmentUploads),
    ]);

  const sourceOutboxSeqs = source.outboxRows.map((row) => row.seq);
  const targetOutboxSeqs = targetOutbox.map((row) => row.seq);
  const outboxIdsMatch = idsPresent(sourceOutboxSeqs, targetOutboxSeqs);
  // Order is preserved when the target's copied seqs, in target
  // order, read exactly as the source seqs.
  const targetCopiedSeqs = targetOutboxSeqs.filter((seq) =>
    sourceOutboxSeqs.includes(seq),
  );
  const seqOrderPreserved =
    outboxIdsMatch &&
    targetCopiedSeqs.length === sourceOutboxSeqs.length &&
    sourceOutboxSeqs.every((seq, index) => targetCopiedSeqs[index] === seq);

  const sourceSyncKeys = source.syncStateRows.map(
    (row) => `${row.tenantId}:${row.userId}:${row.deviceId}`,
  );
  const targetSyncKeys = targetSyncState.map(
    (row) => `${row.tenantId}:${row.userId}:${row.deviceId}`,
  );
  const syncStateMatch = idsPresent(sourceSyncKeys, targetSyncKeys);

  const sourceCaptureIds = [
    ...source.pendingSalesOrders.map((row) => row.id),
    ...source.pendingSalesInvoices.map((row) => row.id),
    ...source.pendingCustomerPayments.map((row) => row.id),
    ...source.pendingStockMovements.map((row) => row.id),
  ];
  const targetCaptureIds = [
    ...pendingCaptures(targetOrders).map((row) => row.id),
    ...pendingCaptures(targetInvoices).map((row) => row.id),
    ...pendingCaptures(targetPayments).map((row) => row.id),
    ...pendingCaptures(targetMovements).map((row) => row.id),
  ];
  const capturesMatch = idsPresent(sourceCaptureIds, targetCaptureIds);

  const sourceAttachmentIds = source.attachmentRows.map((row) => row.id);
  const targetAttachmentIds = targetAttachments.map((row) => row.id);
  const attachmentsMatch = idsPresent(sourceAttachmentIds, targetAttachmentIds);

  const outboxDetail: VerificationReport['outbox'] = {
    source: source.outboxRows.length,
    target: targetOutbox.length,
    idsMatch: outboxIdsMatch,
    seqOrderPreserved,
  };
  const syncStateDetail: VerificationDetail = {
    source: source.syncStateRows.length,
    target: targetSyncState.length,
    idsMatch: syncStateMatch,
  };
  const captures: VerificationDetail = {
    source: sourceCaptureIds.length,
    target: targetCaptureIds.length,
    idsMatch: capturesMatch,
  };
  const attachmentUploadsDetail: VerificationDetail = {
    source: source.attachmentRows.length,
    target: targetAttachments.length,
    idsMatch: attachmentsMatch,
  };
  const ok =
    outboxIdsMatch &&
    seqOrderPreserved &&
    syncStateMatch &&
    capturesMatch &&
    attachmentsMatch;
  return { ok, outbox: outboxDetail, syncState: syncStateDetail, captures, attachmentUploads: attachmentUploadsDetail };
}

export interface MigrateDeps {
  sourceDb: ExpoDrizzleDb;
  targetDb: PowerSyncDrizzleDb;
  /**
   * Called after copy + verify succeed, while the old file is
   * still on disk. The wiring (client.ts) flips the in-memory
   * engine here so later reads use the new file; the engine
   * registry persists the `sync_engine` key.
   */
  onMigrated?: () => void;
}

/**
 * Copy the durable local state from the expo-sqlite file into the
 * PowerSync file and verify it. The target's tables must already
 * exist — the caller runs `powerSyncDb.init()` first (the SDK
 * creates tables from DrizzleAppSchema). Re-runnable and safe to
 * retry after a crash: inserts skip existing rows. Never deletes
 * or modifies the source file.
 */
export async function migrateToPowerSync(
  deps: MigrateDeps,
): Promise<MigrationReport> {
  const source = await readSource(deps.sourceDb);
  const before = await countTarget(deps.targetDb);

  await insertAll(deps.targetDb, outbox, source.outboxRows);
  await insertAll(deps.targetDb, syncState, source.syncStateRows);
  await insertAll(deps.targetDb, salesOrders, source.pendingSalesOrders);
  await insertAll(deps.targetDb, salesInvoices, source.pendingSalesInvoices);
  await insertAll(deps.targetDb, customerPayments, source.pendingCustomerPayments);
  await insertAll(deps.targetDb, stockMovements, source.pendingStockMovements);
  await insertAll(deps.targetDb, attachmentUploads, source.attachmentRows);

  const verified = await verifyMigration(deps);
  if (!verified.ok) {
    throw new MigrationVerificationError(verified);
  }

  const after = await countTarget(deps.targetDb);
  const copied: TableCounts = {
    outbox: after.outbox - before.outbox,
    syncState: after.syncState - before.syncState,
    salesOrders: after.salesOrders - before.salesOrders,
    salesInvoices: after.salesInvoices - before.salesInvoices,
    customerPayments: after.customerPayments - before.customerPayments,
    stockMovements: after.stockMovements - before.stockMovements,
    attachmentUploads: after.attachmentUploads - before.attachmentUploads,
  };
  const alreadyMigrated = Object.values(copied).every((count) => count === 0);

  deps.onMigrated?.();
  return { copied, verified, alreadyMigrated };
}

export interface CutoverDeps {
  sourceDb: ExpoDrizzleDb;
  targetDb: PowerSyncDrizzleDb;
  /**
   * Deletes the old expo-sqlite file. The wiring (client.ts)
   * closes the expo handle first, then `deleteDatabaseSync`.
   * Injected so tests can prove the guard without touching disk.
   */
  deleteOldDb: () => void | Promise<void>;
}

/**
 * Final step, called by the engine registry ONLY after the first
 * successful PowerSync sync completes: re-verify the migration,
 * refuse while the target outbox still holds pending entries, then
 * delete the old expo-sqlite file. The outbox guard is absolute —
 * deleting the old file with a non-empty outbox would strand
 * offline work that only exists there.
 */
export async function completePowerSyncMigration(
  deps: CutoverDeps,
): Promise<{ deletedOldDb: true }> {
  const verified = await verifyMigration(deps);
  if (!verified.ok) {
    throw new MigrationVerificationError(verified);
  }
  const targetOutbox = await deps.targetDb.select().from(outbox);
  const pending = targetOutbox.filter((row) => row.status === 'pending');
  if (pending.length > 0) {
    throw new CutoverBlockedError(pending.length);
  }
  await deps.deleteOldDb();
  return { deletedOldDb: true };
}
