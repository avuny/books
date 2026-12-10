/**
 * Inventory adjustment types. Re-exported from contracts — never redefined here.
 * Mirrors apps/web/src/features/inventory-adjustment-module/types.ts.
 */
export type {
  CreateInventoryAdjustmentInput,
  InventoryAdjustmentDto,
  InventoryAdjustmentLineDto,
  InventoryAdjustmentLineInput,
  InventoryAdjustmentListItemDto,
  InventoryAdjustmentReasonDto,
  StockSnapshotDto,
  UpdateInventoryAdjustmentInput,
} from '@avuny/contracts/inventory-adjustment';
export type { InventoryAdjustmentStatus } from '@avuny/contracts/inventory-adjustment';

/** Status filter for the adjustment list. `all` sends no `status` param. */
export type InventoryAdjustmentStatusFilter =
  | 'all'
  | 'DRAFT'
  | 'CONFIRMED'
  | 'CANCELLED';
