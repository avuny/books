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
  'purchase_orders',
] as const;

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
    version: integer('version').notNull().default(1),
    updatedAt: text('updated_at'),
  },
  (t) => [index('items_tenant_idx').on(t.tenantId)],
);

export const parties = sqliteTable(
  'parties',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    name: text('name').notNull(),
    version: integer('version').notNull().default(1),
  },
  (t) => [index('parties_tenant_idx').on(t.tenantId)],
);

export const schema = { items, outbox, parties, syncState };
export type Schema = typeof schema;
