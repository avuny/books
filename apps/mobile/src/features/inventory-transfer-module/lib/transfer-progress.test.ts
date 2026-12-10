import { describe, expect, it } from 'vitest';
import type { InventoryTransferDto } from '@avuny/contracts/inventory-transfer';
import {
  canCancelTransfer,
  canDispatchTransfer,
  canReceiveTransfer,
  canReverseTransfer,
  pendingReceiveLines,
} from './transfer-progress';

const WAREHOUSE_A = '10000000-0000-4000-8000-000000000007';
const WAREHOUSE_B = '10000000-0000-4000-8000-000000000015';
const LOCATION_A = '10000000-0000-4000-8000-000000000006';
const LOCATION_B = '10000000-0000-4000-8000-000000000016';
const ITEM_ID = '10000000-0000-4000-8000-000000000003';
const UNIT_ID = '10000000-0000-4000-8000-000000000013';

function transfer(
  overrides: Partial<InventoryTransferDto>,
): InventoryTransferDto {
  return {
    id: '10000000-0000-4000-8000-000000000001',
    number: 'TRF-0001',
    referenceNumber: null,
    date: '2026-12-01',
    sourceWarehouseId: WAREHOUSE_A,
    destinationWarehouseId: WAREHOUSE_B,
    description: null,
    status: 'IN_TRANSIT',
    dispatchedAt: '2026-12-01T10:00:00.000Z',
    dispatchedBy: null,
    dispatchStockMovementId: null,
    createdBy: null,
    lines: [
      {
        id: '10000000-0000-4000-8000-000000000017',
        transferId: '10000000-0000-4000-8000-000000000001',
        lineNo: 1,
        itemId: ITEM_ID,
        itemName: 'Cement',
        sourceLocationId: LOCATION_A,
        destinationLocationId: LOCATION_B,
        unitId: UNIT_ID,
        baseUnitId: UNIT_ID,
        requestedQty: '10',
        requestedBaseQty: '10',
        dispatchedBaseQty: '10',
        notes: null,
        allocations: [
          {
            id: '10000000-0000-4000-8000-000000000018',
            lineId: '10000000-0000-4000-8000-000000000017',
            batchId: null,
            dispatchedBaseQty: '10',
            receivedBaseQty: '4',
            lostBaseQty: '0',
            returnedBaseQty: '0',
            pendingBaseQty: '6',
          },
        ],
        createdAt: '2026-12-01T10:00:00.000Z',
        updatedAt: '2026-12-01T10:00:00.000Z',
      },
    ],
    events: [],
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

describe('pendingReceiveLines', () => {
  it('builds receive lines only for allocations with pending quantity', () => {
    const lines = pendingReceiveLines(transfer({}));
    expect(lines).toHaveLength(1);
    expect(lines?.[0]?.baseQuantity).toBe('6');
    expect(lines?.[0]?.destinationLocationId).toBe(LOCATION_B);
  });

  it('returns null when nothing is pending', () => {
    const received = transfer({
      status: 'RECEIVED',
      lines: [
        {
          ...transfer({}).lines[0]!,
          allocations: [
            {
              ...transfer({}).lines[0]!.allocations[0]!,
              receivedBaseQty: '10',
              pendingBaseQty: '0',
            },
          ],
        },
      ],
    });
    expect(pendingReceiveLines(received)).toBeNull();
  });
});

describe('transfer action gating', () => {
  it('dispatch and cancel only for drafts', () => {
    expect(canDispatchTransfer(transfer({ status: 'DRAFT' }))).toBe(true);
    expect(canDispatchTransfer(transfer({}))).toBe(false);
    expect(canCancelTransfer(transfer({ status: 'DRAFT' }))).toBe(true);
    expect(canCancelTransfer(transfer({}))).toBe(false);
  });

  it('receive only while something is in transit', () => {
    expect(canReceiveTransfer(transfer({}))).toBe(true);
    expect(canReceiveTransfer(transfer({ status: 'DRAFT' }))).toBe(false);
    expect(canReceiveTransfer(transfer({ status: 'RECEIVED' }))).toBe(false);
  });

  it('reverse only before anything was received', () => {
    const untouched = transfer({
      lines: [
        {
          ...transfer({}).lines[0]!,
          allocations: [
            {
              ...transfer({}).lines[0]!.allocations[0]!,
              receivedBaseQty: '0',
              pendingBaseQty: '10',
            },
          ],
        },
      ],
    });
    expect(canReverseTransfer(untouched)).toBe(true);
    expect(canReverseTransfer(transfer({}))).toBe(false);
  });
});
