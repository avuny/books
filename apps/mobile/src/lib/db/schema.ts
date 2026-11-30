/**
 * Offline SQLite schema (Drizzle / expo-sqlite).
 * This is the phone's copy of server data, plus the outbox.
 * It is NOT the source of truth — the server is.
 * Column lists here are illustrative for the first synced tables;
 * add a table only when its contract module and Sync Stream exist.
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

export const outboxSchema = `
CREATE TABLE IF NOT EXISTS outbox (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  entity TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  op TEXT NOT NULL,
  patch TEXT NOT NULL,
  schema_version INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  error TEXT
);
CREATE TABLE IF NOT EXISTS sync_state (
  tenant_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  device_id TEXT NOT NULL,
  last_checkpoint TEXT,
  last_sync_at TEXT,
  schema_version INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (tenant_id, user_id, device_id)
);
`;
