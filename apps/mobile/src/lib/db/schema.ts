import { index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/**
 * Offline SQLite schema — Drizzle ORM, sqlite-core dialect.
 *
 * This is NOT pure SQLite raw SQL. Drizzle is used on purpose:
 * the server already uses Drizzle with PostgreSQL in packages/db,
 * so the team already knows schema-first, type-safe queries,
 * relations and drizzle-kit migrations. Pure expo-sqlite would
 * mean raw SQL strings, hand-written types, and no migrations.
 *
 * Caveat: this is a separate sqlite schema, not the server pg
 * schema. Do not import packages/db here — it is pg-core and
 * server-only. Mirror the fields you sync, with sqlite types
 * only (text / integer / real). PowerSync can infer its client
 * schema from these tables with DrizzleAppSchema — see client.ts.
 *
 * This is the phone's copy of server data, plus the outbox.
 * It is NOT the source of truth — the server is.
 * Add a table only when its contract module and Sync Stream exist.
 *
 * Phase 1: sales_orders, sales_invoices, customer_payments and
 * stock_movements are CAPTURE tables. A row with syncStatus
 * 'pending' is a local capture that has not been acknowledged by
 * the server yet — an invoice/payment shown from one of these rows
 * is PENDING, never Paid. `version` is the server change_log
 * version (baseVersion for the next mutation). `lastSyncedAt` is
 * what the UI shows as "last synced …".
 *
 * Migration: after changing this file, run `pnpm db:generate`
 * (drizzle-kit) and commit the generated SQL. Never hand-edit the
 * generated migration. The Phase 1 migration for these tables is
 * still to be generated — see apps/server SPEC §8.
 *
 * Phase 3: `attachmentUploads` is a durable queue (the Phase 2
 * in-memory queue lost entries on app kill). The file BYTES are
 * not in SQLite — `localUri` points at the file in the app's
 * document directory (attachments live outside Caches/tmp, which
 * the OS can purge). The queue stores the presigned `key` and the
 * server `attachmentId`; an entry leaves the queue only when the
 * server confirms it, never on upload alone.
 */
export const offlineTables = [
  'items',
  'item_categories',
  'units',
  'unit_collections',
  'warehouses',
  'warehouse_locations',
  'parties',
  'sales_orders',
  'sales_invoices',
  'customer_payments',
  'stock_movements',
  'stock_movement_lines',
] as const;
// NOTE (2026-12-01, SyncEngine Phase 3): `purchase_orders` was listed
// here but has NO table in this schema, NO stream, and the server
// change feed cannot emit it — `SYNC_ENTITIES` in
// @avuny/contracts/sync is exactly the six entities applyChange
// handles. It was removed rather than silently adding a table with
// no feed behind it. If purchase orders ever become syncable, the
// contract, the stream, the table and the apply mapping must land
// together; the contract test in
// src/lib/sync/__tests__/sync-contract.test.ts fails loudly until
// they do.

/** Per-record sync state shown in the UI: pending / synced / failed. */
export const syncStatus = () => text('sync_status').notNull().default('pending');
export const lastSyncedAt = () => text('last_synced_at');
/** Server `updatedAt` of the row, as carried by the change feed (ISO datetime). Distinct from `lastSyncedAt` (when the phone applied it). */
export const updatedAtCol = () => text('updated_at');
export const versionCol = () => integer('version').notNull().default(1);

export const outbox = sqliteTable(
  'outbox',
  {
    seq: integer('seq').primaryKey({ autoIncrement: true }),
    id: text('id').notNull().unique(),
    entity: text('entity').notNull(),
    entityId: text('entity_id').notNull(),
    op: text('op').notNull(),
    patch: text('patch').notNull(),
    baseVersion: integer('base_version'),
    schemaVersion: integer('schema_version').notNull(),
    attempts: integer('attempts').notNull().default(0),
    status: text('status').notNull().default('pending'),
    error: text('error'),
  },
  (t) => [index('outbox_status_idx').on(t.status), index('outbox_entity_idx').on(t.entity, t.entityId)],
);

export const syncState = sqliteTable(
  'sync_state',
  {
    tenantId: text('tenant_id').notNull(),
    userId: text('user_id').notNull(),
    deviceId: text('device_id').notNull(),
    lastCheckpoint: text('last_checkpoint'),
    lastSyncAt: text('last_sync_at'),
    schemaVersion: integer('schema_version').notNull().default(1),
    /**
     * One-owner sync engine (SyncEngine Phase 2/3, see
     * src/lib/sync/engine.ts). 'powersync' | 'checkpoint'; NULL means
     * "never chosen" and reads as 'checkpoint' — when PowerSync is
     * not configured at all, the engine is 'checkpoint'. Restarts
     * resume the same owner. Read by getDb()'s engine routing.
     */
    syncEngine: text('sync_engine'),
    /**
     * Engine-switch guard, persisted alongside the owner: 1 while a
     * switch is in flight (disconnect old engine → snapshot/connect
     * new engine). While set, no engine's apply path may run — a
     * pull that lands mid-switch would write rows the new engine
     * is about to replace. Mirrored in memory in engine.ts.
     */
    syncSwitching: integer('sync_switching').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.userId, t.deviceId] })],
);

export const items = sqliteTable(
  'items',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    name: text('name').notNull(),
    /** Server SKU (nullable in the item DTO). Was insert-only-missing before Phase 3: the old apply mapped `name` only. */
    sku: text('sku'),
    /** Server `isActive` (1/0). Inactive items stay on the phone (they may still be referenced by old documents) but must not be offered for new sales. */
    isActive: integer('is_active').notNull().default(1),
    version: versionCol(),
    syncStatus: syncStatus(),
    updatedAt: updatedAtCol(),
    lastSyncedAt: lastSyncedAt(),
  },
  (t) => [index('items_tenant_idx').on(t.tenantId)],
);

export const parties = sqliteTable(
  'parties',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    /** Server `displayName` (the party DTO has no `name` field — the old apply read `data.name`, which the server never sends). */
    name: text('name').notNull(),
    /** Server `partyType` (e.g. CUSTOMER / SUPPLIER). */
    partyType: text('party_type'),
    version: versionCol(),
    syncStatus: syncStatus(),
    updatedAt: updatedAtCol(),
    lastSyncedAt: lastSyncedAt(),
  },
  (t) => [index('parties_tenant_idx').on(t.tenantId)],
);

export const itemCategories = sqliteTable(
  'item_categories',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    name: text('name').notNull(),
    version: versionCol(),
    syncStatus: syncStatus(),
    updatedAt: updatedAtCol(),
    lastSyncedAt: lastSyncedAt(),
  },
  (t) => [index('item_categories_tenant_idx').on(t.tenantId)],
);

export const units = sqliteTable(
  'units',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    name: text('name').notNull(),
    symbol: text('symbol'),
    version: versionCol(),
    syncStatus: syncStatus(),
    updatedAt: updatedAtCol(),
    lastSyncedAt: lastSyncedAt(),
  },
  (t) => [index('units_tenant_idx').on(t.tenantId)],
);

export const unitCollections = sqliteTable(
  'unit_collections',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    name: text('name').notNull(),
    version: versionCol(),
    syncStatus: syncStatus(),
    updatedAt: updatedAtCol(),
    lastSyncedAt: lastSyncedAt(),
  },
  (t) => [index('unit_collections_tenant_idx').on(t.tenantId)],
);

export const warehouses = sqliteTable(
  'warehouses',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    name: text('name').notNull(),
    version: versionCol(),
    syncStatus: syncStatus(),
    updatedAt: updatedAtCol(),
    lastSyncedAt: lastSyncedAt(),
  },
  (t) => [index('warehouses_tenant_idx').on(t.tenantId)],
);

export const warehouseLocations = sqliteTable(
  'warehouse_locations',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    warehouseId: text('warehouse_id').notNull(),
    name: text('name').notNull(),
    code: text('code'),
    version: versionCol(),
    syncStatus: syncStatus(),
    updatedAt: updatedAtCol(),
    lastSyncedAt: lastSyncedAt(),
  },
  (t) => [index('warehouse_locations_tenant_idx').on(t.tenantId)],
);

/**
 * Sales-order drafts. Created offline as DRAFT, confirmed only by the
 * server. `status` is the server status (DRAFT / CONFIRMED / CLOSED /
 * CANCELLED); a row whose syncStatus is 'pending' has not been
 * acknowledged yet — it is a local draft, not a confirmed order.
 */
export const salesOrders = sqliteTable(
  'sales_orders',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    number: text('number'),
    partyId: text('party_id'),
    status: text('status').notNull().default('DRAFT'),
    totalAmount: text('total_amount'),
    version: versionCol(),
    syncStatus: syncStatus(),
    updatedAt: updatedAtCol(),
    lastSyncedAt: lastSyncedAt(),
  },
  (t) => [index('sales_orders_tenant_idx').on(t.tenantId)],
);

/**
 * Sales-invoice DRAFT captures. The server stores the replayed
 * capture in sync_captures (status CAPTURED) — there is deliberately
 * no posted invoice behind a pending row. Never render a pending
 * invoice as paid or posted.
 */
export const salesInvoices = sqliteTable(
  'sales_invoices',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    number: text('number'),
    partyId: text('party_id'),
    salesOrderId: text('sales_order_id'),
    status: text('status').notNull().default('DRAFT'),
    totalAmount: text('total_amount'),
    version: versionCol(),
    syncStatus: syncStatus(),
    updatedAt: updatedAtCol(),
    lastSyncedAt: lastSyncedAt(),
  },
  (t) => [index('sales_invoices_tenant_idx').on(t.tenantId)],
);

/**
 * Customer-payment CAPTURES. A pending row is a promise, never Paid:
 * it can only allocate once its invoice is POSTED (server-side,
 * Phase 2 promotion). `expiresAt` = capturedAt + 72h; an expired
 * capture is the seller's loss and must be shown as failed, not paid.
 */
export const customerPayments = sqliteTable(
  'customer_payments',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    number: text('number'),
    partyId: text('party_id'),
    salesInvoiceId: text('sales_invoice_id'),
    method: text('method'),
    amountMinor: text('amount_minor'),
    status: text('status').notNull().default('PENDING'),
    expiresAt: text('expires_at'),
    version: versionCol(),
    syncStatus: syncStatus(),
    updatedAt: updatedAtCol(),
    lastSyncedAt: lastSyncedAt(),
  },
  (t) => [index('customer_payments_tenant_idx').on(t.tenantId)],
);

/**
 * Append-only stock movement captures. Quantities are signed deltas
 * in the item's base unit, never "new stock = N". A `sale` capture is
 * a local reservation: local available stock = server stock minus
 * pending reservations (see src/lib/sync/pos.ts). The final stock
 * deduction happens server-side at promotion (Phase 2).
 */
export const stockMovements = sqliteTable(
  'stock_movements',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    type: text('type').notNull(),
    sourceType: text('source_type'),
    sourceId: text('source_id'),
    status: text('status').notNull().default('CAPTURED'),
    /** Server `postedAt` (the movement DTO carries it; the old apply dropped it, so movements could not be ordered chronologically for on-hand derivation). */
    postedAt: text('posted_at'),
    version: versionCol(),
    syncStatus: syncStatus(),
    updatedAt: updatedAtCol(),
    lastSyncedAt: lastSyncedAt(),
  },
  (t) => [index('stock_movements_tenant_idx').on(t.tenantId)],
);

/**
 * Stock movement LINES (SyncEngine Phase 3).
 *
 * Decision (pinned, do not silently change): the server change feed
 * carries `stock_movement_lines` — the posted movement DTO has a
 * `lines` array and the capture patch has one too — so the client
 * STORES them in this table instead of deriving from the movement
 * row. Deriving would drop per-item/per-location quantities, and
 * on-hand is derived from movements (audit §1.1: "the phone derives
 * on-hand from movements"), which is impossible without the lines.
 * Lines are owned by their movement: applyChange replaces a
 * movement's lines wholesale on upsert and deletes them on movement
 * delete; bootstrap wipes them with the synced movements. Lines are
 * never written by local capture code (captures live in the outbox
 * + the movement row), so wiping them on bootstrap loses no local
 * work. A capture line has no server id — its stored id is the
 * deterministic `${movementId}:${lineNo}` (see checkpoint.ts).
 * No FKs exist in this sqlite schema (see checkpoint.ts) — the
 * movementId link is by convention, enforced by the apply order.
 */
export const stockMovementLines = sqliteTable(
  'stock_movement_lines',
  {
    id: text('id').primaryKey(),
    movementId: text('movement_id').notNull(),
    lineNo: integer('line_no').notNull(),
    itemId: text('item_id').notNull(),
    batchId: text('batch_id'),
    fromLocationId: text('from_location_id'),
    toLocationId: text('to_location_id'),
    /** Positive decimal string in the item's base unit, as the server sends it. */
    quantity: text('quantity').notNull(),
    tenantId: text('tenant_id').notNull(),
  },
  (t) => [index('stock_movement_lines_movement_idx').on(t.movementId)],
);

/**
 * Durable attachment upload queue (Phase 3).
 *
 * One row per file the user attached offline. Status lifecycle:
 * queued → uploading → uploaded (PUT done, confirm pending) →
 * confirmed (server verified + linked — terminal) | failed |
 * expired (presigned URL lapsed before the PUT — re-presign).
 * `attempts` counts PUT attempts; a row is never deleted on
 * failure, so the UI can show WHY an upload is stuck. The file
 * itself lives at `localUri` (document directory), not in SQLite.
 */
export const attachmentUploads = sqliteTable(
  'attachment_uploads',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    /** Durable path of the file in the app document directory. */
    localUri: text('local_uri').notNull(),
    fileName: text('file_name').notNull(),
    contentType: text('content_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    /** Server-chosen object key, set at presign. Empty until then. */
    key: text('key').notNull().default(''),
    /** Server sync_attachments row id, set at presign. */
    attachmentId: text('attachment_id'),
    parentEntity: text('parent_entity'),
    parentEntityId: text('parent_entity_id'),
    status: text('status').notNull().default('queued'),
    attempts: integer('attempts').notNull().default(0),
    error: text('error'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    index('attachment_uploads_tenant_idx').on(t.tenantId),
    index('attachment_uploads_status_idx').on(t.status),
  ],
);

export const schema = {
  attachmentUploads,
  customerPayments,
  itemCategories,
  items,
  outbox,
  parties,
  salesInvoices,
  salesOrders,
  stockMovementLines,
  stockMovements,
  syncState,
  unitCollections,
  units,
  warehouseLocations,
  warehouses,
};
export type Schema = typeof schema;
