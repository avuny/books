import type {
  ActivityLogAction,
  JournalEntryDto,
  PermissionKey,
  PostBusinessEventInput,
  PostStockMovementInput,
  RoleErrorCode,
  SalesReturnErrorCode,
  StockMovementDto,
} from "@avuny/contracts"
import type { Result } from "@avuny/utils"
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
  id: string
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

/** The outbound allocation a return line gives back, with the cost layers the delivery drew it from. */
export interface AllocationCost {
  id: string
  quantity: string
  batchId: string | null
  allocations: { costLayerId: string; allocatedQty: string; allocatedValue: number }[]
}

/** A cost layer a posted return created, and what is left of it. */
export interface ReturnLayer {
  id: string
  receivedQty: string
  remainingQty: string
  receivedValue: number
  remainingValue: number
}

/** One movement line of a posted document, as the service needs it back from the movement module. */
export interface PostedLine {
  id: string
  lineNo: number
  quantity: string
  batchId: string | null
}

/** The stock movement module, as this module uses it (SPEC R18). */
export interface StockMovementPort {
  post(
    actorId: string | null,
    orgId: string,
    input: PostStockMovementInput,
    tx?: Tx,
    opts?: { engineCosted?: boolean }
  ): Promise<Result<StockMovementDto, any>>
  reverse(
    actorId: string | null,
    orgId: string,
    movementId: string,
    input?: { note?: string },
    tx?: Tx
  ): Promise<Result<StockMovementDto, any>>
}

/**
 * Costing, as this module uses it. A restocked return is a value-in at the value it left with, one layer
 * per allocation it gives back (R13, R31); reversing it takes those layers out again, and refuses when
 * later stock movements consumed them (R28).
 */
export interface CostingPort {
  createLayer(
    input: {
      orgId: string
      itemId: string
      batchId: string | null
      movementLineId: string
      qty: string
      valueMinor: number
      originCostLayerId: string
      currency: string
      receivedAt: Date
    },
    tx: Tx
  ): Promise<void>
  /** Consumes a layer whole against the reversing line, so the trail stays and the layer goes to zero. */
  consumeLayer(input: { orgId: string; costLayerId: string; reversalLineId: string; qty: string; value: number }, tx: Tx): Promise<void>
}

/** Accounting, as this module uses it (R21 to R25). */
export interface AccountingPort {
  postBusinessEvent(actorId: string | null, orgId: string, event: PostBusinessEventInput, tx?: Tx): Promise<Result<JournalEntryDto, any>>
  reverseJournalEntry(
    actorId: string,
    orgId: string,
    id: string,
    input: { date?: string; description?: string },
    tx?: Tx
  ): Promise<Result<JournalEntryDto, any>>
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
  /**
   * The header and its lines. `lock` takes a row lock on the header, which is what makes two posts of the same
   * return serialize: the second one waits, then reads POSTED instead of posting a second movement.
   */
  findAggregate(
    orgId: string,
    id: string,
    tx?: Tx,
    opts?: { lock?: boolean }
  ): Promise<{ row: SalesReturn; lines: SalesReturnLine[] } | null>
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
  /** The cost layers behind each outbound allocation, in the order the delivery took them. */
  allocationCosts(orgId: string, movementLineIds: readonly string[], tx?: Tx): Promise<Map<string, AllocationCost>>
  /** The cost layers a movement's lines created, with what is left of each. */
  layersOfMovementLines(orgId: string, movementLineIds: readonly string[], tx?: Tx): Promise<Map<string, ReturnLayer[]>>
  setLineCost(orgId: string, lineId: string, costAmount: number, tx?: Tx): Promise<void>
  /** R27: a credit note linked to this return that is not itself reversed. */
  hasLiveCreditNote(orgId: string, salesReturnId: string, tx?: Tx): Promise<boolean>
}

export interface SalesReturnServiceDeps {
  repository: SalesReturnRepository
  stockMovement: StockMovementPort
  costing: CostingPort
  accounting: AccountingPort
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
