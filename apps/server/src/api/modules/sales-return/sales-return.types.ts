import type { ActivityLogAction, PermissionKey, RoleErrorCode, SalesReturnErrorCode } from "@avuny/contracts"
import type {
  NewSalesReturn,
  NewSalesReturnLine,
  SalesDelivery,
  SalesDeliveryLine,
  SalesReturn,
  SalesReturnLine,
  Tx,
} from "@avuny/db"

export type Code = SalesReturnErrorCode | RoleErrorCode

export interface SalesReturnDetailRow extends SalesReturn {
  salesDeliveryNumber?: string | null
}
export interface SalesReturnLineDetailRow extends SalesReturnLine {
  itemName?: string | null
  unitSymbol?: string | null
  locationName?: string | null
  batchNumber?: string | null
}
export type NewReturnLine = Omit<NewSalesReturnLine, "orgId" | "id" | "salesReturnId">

/** Base quantities that decide what a delivery line can still return (SPEC R4). */
export interface DeliveryLineQuantities {
  delivered: string
  /** On POSTED return lines, both conditions. */
  returned: string
}

/** One line of the delivery's own stock movement, in movement line order. */
export interface IssuedMovementLine {
  lineNo: number
  itemId: string
  batchId: string | null
  quantity: string
}

export interface StockLocation {
  id: string
  warehouseId: string
  isStockable: boolean
}

export interface SalesReturnListFilter {
  /** 1-based page number and its size; the route caps the size (SALES_RETURN_LIST_MAX_PAGE_SIZE). */
  page: number
  pageSize: number
  status?: "DRAFT" | "POSTED" | "REVERSED"
  partyId?: string
  salesDeliveryId?: string
  from?: string
  to?: string
}

export interface SalesReturnRepository {
  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>
  maxNumberSuffix(orgId: string, tx?: Tx): Promise<number>
  insertAggregate(
    orgId: string,
    values: Omit<NewSalesReturn, "orgId" | "id">,
    lines: readonly NewReturnLine[],
    tx?: Tx
  ): Promise<{ ok: true; row: SalesReturn } | { ok: false; reason: "number_taken" }>
  findAggregate(orgId: string, id: string, tx?: Tx): Promise<{ row: SalesReturn; lines: SalesReturnLine[] } | null>
  findDetail(
    orgId: string,
    id: string,
    tx?: Tx
  ): Promise<{ row: SalesReturnDetailRow; lines: SalesReturnLineDetailRow[] } | null>
  /** One page of returns, plus the total that matches the filters (not just this page). */
  list(
    orgId: string,
    filter: SalesReturnListFilter
  ): Promise<{ rows: { row: SalesReturnDetailRow; lines: SalesReturnLineDetailRow[] }[]; total: number }>
  updateHeader(orgId: string, id: string, patch: Partial<Omit<NewSalesReturn, "orgId" | "id">>, tx?: Tx): Promise<SalesReturn | null>
  replaceLines(orgId: string, id: string, lines: readonly NewReturnLine[], tx?: Tx): Promise<void>
  deleteById(orgId: string, id: string, tx?: Tx): Promise<void>
  /** The delivery and its lines. The lines are locked (FOR UPDATE) when `lock` is set. */
  loadDelivery(
    orgId: string,
    deliveryId: string,
    opts: { lock: boolean },
    tx?: Tx
  ): Promise<{ row: SalesDelivery; lines: SalesDeliveryLine[] } | null>
  quantities(
    orgId: string,
    deliveryLineIds: readonly string[],
    excludeReturnId: string | null,
    tx?: Tx
  ): Promise<Map<string, DeliveryLineQuantities>>
  findLocation(orgId: string, locationId: string, tx?: Tx): Promise<StockLocation | null>
  /** The delivery's stock movement lines, in line order, with their batches. */
  movementLines(orgId: string, movementId: string, tx?: Tx): Promise<IssuedMovementLine[]>
  batchNumbers(orgId: string, batchIds: readonly string[], tx?: Tx): Promise<Map<string, string>>
  /** The outbound allocations of each delivery line: its movement lines, one per batch slice (Q8). */
  allocationsByDeliveryLine(
    orgId: string,
    deliveryLineIds: readonly string[],
    tx?: Tx
  ): Promise<Map<string, { id: string; batchId: string | null; quantity: string }[]>>
  /** Base quantity already returned against each allocation by POSTED returns. */
  returnedByAllocation(
    orgId: string,
    movementLineIds: readonly string[],
    excludeReturnId?: string | null,
    tx?: Tx
  ): Promise<Map<string, string>>
}

export interface SalesReturnServiceDeps {
  repository: SalesReturnRepository
  permissions: {
    check(actor: { userId: string }, action: PermissionKey, scope: { resourceId: string; orgId: string }): Promise<boolean>
  }
  activityLog: {
    record(entry: {
      orgId: string
      actorId: string
      action: ActivityLogAction
      resourceId: string
      metadata?: Record<string, unknown>
    }): Promise<unknown>
  }
}
