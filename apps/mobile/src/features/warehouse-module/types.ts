/**
 * Warehouse types. Re-exported from contracts — never redefined here.
 * Mirrors apps/web/src/features/warehouse-module/types.ts.
 */
export type {
  WarehouseDto,
  WarehouseListItemDto,
} from '@avuny/contracts/warehouse';
export type {
  WarehouseLocationListItemDto,
} from '@avuny/contracts/warehouse-location';
export type { StockBalanceDto } from '@avuny/contracts/stock-movement';

/** Status filter for the warehouse list. `all` sends no `isActive` param. */
export type WarehouseStatus = 'all' | 'active' | 'inactive';
/** Type filter for the warehouse list. `all` sends no `type` param. */
export type WarehouseTypeFilter = 'all' | 'physical' | 'virtual';
