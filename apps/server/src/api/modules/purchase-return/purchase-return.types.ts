import type {
  ActivityLogAction,
  JournalEntryDto,
  PermissionKey,
  PostBusinessEventInput,
  PostStockMovementInput,
  PurchaseReturnErrorCode,
  ReverseStockMovementInput,
  RoleErrorCode,
  StockMovementDto,
} from "@avuny/contracts"
import type {
  InventoryCostLayer,
  NewPurchaseReturn,
  NewPurchaseReturnLine,
  PurchaseReceipt,
  PurchaseReceiptLine,
  PurchaseReturn,
  PurchaseReturnLine,
  Tx,
} from "@avuny/db"
import type { Result } from "@avuny/utils"

export type Code = PurchaseReturnErrorCode | RoleErrorCode

export interface PurchaseReturnDetailRow extends PurchaseReturn {
  purchaseReceiptNumber?: string | null
}
export interface PurchaseReturnLineDetailRow extends PurchaseReturnLine {
  itemName?: string | null
  unitSymbol?: string | null
  locationName?: string | null
}
export type NewReturnLine = Omit<NewPurchaseReturnLine, "orgId" | "id" | "purchaseReturnId">

/** Base quantities that decide what a receipt line can still return (spec PR4, PR16, PR22). */
export interface ReceiptLineQuantities {
  accepted: string
  /** Billed on POSTED vendor bills. */
  billed: string
  /** On POSTED returns against the unbilled part. */
  returnedUnbilled: string
  /** On POSTED returns against the billed part. */
  returnedBilled: string
}

export interface StockLocation {
  id: string
  warehouseId: string
  isStockable: boolean
}

export interface PurchaseReturnRepository {
  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>
  maxNumberSuffix(orgId: string, tx?: Tx): Promise<number>
  insertAggregate(
    orgId: string,
    values: Omit<NewPurchaseReturn, "orgId" | "id">,
    lines: readonly NewReturnLine[],
    tx?: Tx
  ): Promise<{ ok: true; row: PurchaseReturn } | { ok: false; reason: "number_taken" }>
  findAggregate(orgId: string, id: string, tx?: Tx): Promise<{ row: PurchaseReturn; lines: PurchaseReturnLine[] } | null>
  findDetail(
    orgId: string,
    id: string,
    tx?: Tx
  ): Promise<{ row: PurchaseReturnDetailRow; lines: PurchaseReturnLineDetailRow[] } | null>
  listByReceipt(orgId: string, receiptId: string): Promise<{ row: PurchaseReturnDetailRow; lines: PurchaseReturnLineDetailRow[] }[]>
  updateHeader(orgId: string, id: string, patch: Partial<Omit<NewPurchaseReturn, "orgId" | "id">>, tx?: Tx): Promise<PurchaseReturn | null>
  replaceLines(orgId: string, id: string, lines: readonly NewReturnLine[], tx?: Tx): Promise<void>
  setLineCost(orgId: string, lineId: string, engineCostAmount: number, tx?: Tx): Promise<void>
  deleteById(orgId: string, id: string, tx?: Tx): Promise<void>
  /** The receipt and its lines. The lines are locked (FOR UPDATE) when `lock` is set, which serializes with vendor bills and receipt reversal. */
  loadReceipt(
    orgId: string,
    receiptId: string,
    opts: { lock: boolean },
    tx?: Tx
  ): Promise<{ row: PurchaseReceipt; lines: PurchaseReceiptLine[] } | null>
  /** True when a POSTED supplier credit note credits one of the return's lines. */
  hasPostedCreditNotes(orgId: string, id: string, tx?: Tx): Promise<boolean>
  quantities(orgId: string, receiptLineIds: readonly string[], excludeReturnId: string | null, tx?: Tx): Promise<Map<string, ReceiptLineQuantities>>
  findLocation(orgId: string, locationId: string, tx?: Tx): Promise<StockLocation | null>
  /** Lines of a stock movement with their ids, by line number. */
  findMovementLines(orgId: string, movementId: string, tx?: Tx): Promise<{ id: string; lineNo: number }[]>
  /** Names for the detail view of a new document, used by the receipt party. */
  isWeightedAverage(orgId: string, itemId: string, tx?: Tx): Promise<boolean>
}

export interface StockMovementPort {
  post(
    actorId: string | null,
    orgId: string,
    input: PostStockMovementInput,
    tx?: Tx,
    opts?: { engineCosted?: boolean; reportCosted?: boolean }
  ): Promise<Result<StockMovementDto & { costedOutByLineId?: Record<string, string> }, any>>
  reverse(
    actorId: string | null,
    orgId: string,
    movementId: string,
    input?: ReverseStockMovementInput,
    tx?: Tx
  ): Promise<Result<StockMovementDto, any>>
}

export interface CostingPort {
  /** FIFO: takes quantity only from the layers one earlier movement line created (the receipt line). Uncovered quantity is returned. */
  consumeLayersOfSourceLine(
    input: { orgId: string; sourceMovementLineId: string; qty: string; outgoingMovementLineId: string },
    tx: Tx
  ): Promise<{ taken: { layer: InventoryCostLayer; qty: string; value: number }[]; uncoveredQty: string }>
  /** Gives back what an outgoing line took from FIFO layers. */
  restoreAllocationsOfLine(orgId: string, outgoingMovementLineId: string, tx: Tx): Promise<number>
}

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

export interface PurchaseReturnServiceDeps {
  repository: PurchaseReturnRepository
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
