/**
 * Inventory transfer types. Re-exported from contracts — never redefined here.
 * Mirrors apps/web/src/features/inventory-transfer-module (inventory-transfer-api.ts).
 */
export type {
  CreateInventoryTransferInput,
  InventoryTransferAllocationDto,
  InventoryTransferDto,
  InventoryTransferEventDto,
  InventoryTransferLineDto,
  InventoryTransferLineInput,
  InventoryTransferListItemDto,
  ReceiveInventoryTransferInput,
  UpdateInventoryTransferInput,
} from '@avuny/contracts/inventory-transfer';
export type { InventoryTransferStatus } from '@avuny/contracts/inventory-transfer';

/** Status filter for the transfer list. `all` sends no `status` param. */
export type InventoryTransferStatusFilter =
  | 'all'
  | 'DRAFT'
  | 'IN_TRANSIT'
  | 'PARTIALLY_RECEIVED'
  | 'RECEIVED'
  | 'CANCELLED';
