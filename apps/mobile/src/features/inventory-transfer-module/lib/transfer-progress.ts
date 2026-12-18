/**
 * Pure helpers for transfer progress and detail actions.
 *
 * The detail "Receive" action receives everything still in transit: its
 * lines are built from the transfer DTO's allocations (`allocationId` +
 * `pendingBaseQty`, at the line's destination location). Quantities are
 * decimal strings compared exactly, never through `Number`.
 */
// Exact decimal comparison lives in the adjustment module's pure lib
// (no shared pure-helpers package exists for mobile features); this is
// a direct import of that pure file, not of the feature's components.
import { compareDecimal } from '../../inventory-adjustment-module/lib/adjustment-lines';
import type {
  InventoryTransferDto,
  ReceiveInventoryTransferInput,
} from '@avuny/contracts/inventory-transfer';

/** "Receive all pending" lines, or null when nothing is in transit. */
export function pendingReceiveLines(
  transfer: InventoryTransferDto,
): ReceiveInventoryTransferInput['lines'] | null {
  const lines: ReceiveInventoryTransferInput['lines'] = [];
  for (const line of transfer.lines) {
    for (const allocation of line.allocations) {
      if (compareDecimal(allocation.pendingBaseQty, '0') > 0) {
        lines.push({
          allocationId: allocation.id,
          baseQuantity: allocation.pendingBaseQty,
          destinationLocationId: line.destinationLocationId,
        });
      }
    }
  }
  return lines.length > 0 ? lines : null;
}

export function transferHasPending(transfer: InventoryTransferDto): boolean {
  return pendingReceiveLines(transfer) !== null;
}

export const canDispatchTransfer = (transfer: InventoryTransferDto): boolean =>
  transfer.status === 'DRAFT';

export const canReceiveTransfer = (transfer: InventoryTransferDto): boolean =>
  (transfer.status === 'IN_TRANSIT' || transfer.status === 'PARTIALLY_RECEIVED') &&
  transferHasPending(transfer);

export const canSettleTransfer = (transfer: InventoryTransferDto): boolean =>
  (transfer.status === 'IN_TRANSIT' || transfer.status === 'PARTIALLY_RECEIVED') &&
  transferHasPending(transfer);

/** Reverse is only possible before anything was received. */
export function canReverseTransfer(transfer: InventoryTransferDto): boolean {
  if (transfer.status !== 'IN_TRANSIT') return false;
  return transfer.lines.every((line) =>
    line.allocations.every(
      (allocation) => compareDecimal(allocation.receivedBaseQty, '0') === 0,
    ),
  );
}

export const canCancelTransfer = (transfer: InventoryTransferDto): boolean =>
  transfer.status === 'DRAFT';
