/**
 * Offline SQLite schema — re-exported from `@avuny/sync`, where the
 * sync-domain tables now live (single source of truth). This file
 * stays the path drizzle-kit and the app import: `drizzle.config.ts`
 * points here, and it follows the re-export into the package dist
 * (build `@avuny/sync` before running `db:generate`).
 */
export {
  attachmentUploads,
  customerPayments,
  itemCategories,
  items,
  lastSyncedAt,
  offlineTables,
  outbox,
  parties,
  salesInvoices,
  salesOrders,
  schema,
  stockMovementLines,
  stockMovements,
  syncState,
  syncStatus,
  unitCollections,
  units,
  updatedAtCol,
  versionCol,
  warehouseLocations,
  warehouses,
  type Schema,
} from '@avuny/sync';
