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
  'purchase_orders',
] as const;

/** Per-record sync state shown in the UI: pending / synced / failed. */
export const syncStatus = () => text('sync_status').notNull().default('pending');
export const lastSyncedAt = () => text('last_synced_at');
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
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.userId, t.deviceId] })],
);

export const items = sqliteTable(
  'items',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    name: text('name').notNull(),
    version: versionCol(),
    syncStatus: syncStatus(),
    updatedAt: text('updated_at'),
    lastSyncedAt: lastSyncedAt(),
  },
  (t) => [index('items_tenant_idx').on(t.tenantId)],
);

export const parties = sqliteTable(
  'parties',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    name: text('name').notNull(),
    version: versionCol(),
    syncStatus: syncStatus(),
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
    version: versionCol(),
    syncStatus: syncStatus(),
    lastSyncedAt: lastSyncedAt(),
  },
  (t) => [index('stock_movements_tenant_idx').on(t.tenantId)],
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
  stockMovements,
  syncState,
  unitCollections,
  units,
  warehouseLocations,
  warehouses,
};
export type Schema = typeof schema;
