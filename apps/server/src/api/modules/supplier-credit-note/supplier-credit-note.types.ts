import type {
  ActivityLogAction,
  JournalEntryDto,
  PermissionKey,
  PostBusinessEventInput,
  RoleErrorCode,
  SupplierCreditNoteErrorCode,
} from "@avuny/contracts"
import type {
  NewSupplierCreditNote,
  NewSupplierCreditNoteLine,
  SupplierCreditNote,
  SupplierCreditNoteAllocation,
  SupplierCreditNoteLine,
  Tx,
} from "@avuny/db"
import type { Result } from "@avuny/utils"

export type Code = SupplierCreditNoteErrorCode | RoleErrorCode

export interface SupplierCreditNoteDetailRow extends SupplierCreditNote {
  partyName?: string | null
  purchaseReceiptNumber?: string | null
}
export interface SupplierCreditNoteLineDetailRow extends SupplierCreditNoteLine {
  itemName?: string | null
  purchaseReturnNumber?: string | null
  vendorBillNumber?: string | null
}
export interface SupplierCreditNoteAllocationDetailRow extends SupplierCreditNoteAllocation {
  vendorBillNumber?: string | null
}
export interface SupplierCreditNoteDetail {
  row: SupplierCreditNoteDetailRow
  lines: SupplierCreditNoteLineDetailRow[]
  allocations: SupplierCreditNoteAllocationDetailRow[]
}
export type NewCreditNoteLine = Omit<NewSupplierCreditNoteLine, "orgId" | "id" | "supplierCreditNoteId">

/** A return line with what the credit note needs from its return. */
export interface ReturnLineFacts {
  id: string
  returnId: string
  returnNumber: string
  returnStatus: string
  returnDate: string
  partyId: string
  receiptId: string
  currency: string
  receiptLineId: string
  itemId: string
  unitId: string
  baseUnitFactorSnapshot: string
  against: string
  quantity: string
  baseQuantity: string
  engineCostAmount: number
}

/** A vendor bill line with what the credit note needs from its bill. */
export interface BillLineFacts {
  id: string
  billId: string
  billNumber: string
  billStatus: string
  partyId: string
  receiptLineId: string
  billedBaseQty: string
  netAmount: number
  taxRateBps: number
  /** Bill header totals, for the legacy (no snapshot) withheld share (#972). */
  billSubtotalAmount: number
  billWithheldAmount: number
}

/** What POSTED credit notes already took. */
export interface CreditedSoFar {
  /** Base quantity per return line. */
  byReturnLine: Map<string, string>
  /** Base quantity, net value and tax already credited per bill line. */
  byBillLine: Map<string, { baseQty: string; value: bigint; tax: bigint }>
}

export interface PendingCreditRow {
  partyId: string
  partyName: string | null
  purchaseReceiptId: string
  purchaseReceiptNumber: string | null
  purchaseReturnId: string
  purchaseReturnNumber: string
  returnDate: string
  currency: string
  returnedCost: bigint
  creditedCost: bigint
}

export interface SupplierCreditNoteRepository {
  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>
  maxNumberSuffix(orgId: string, tx?: Tx): Promise<number>
  insertAggregate(
    orgId: string,
    values: Omit<NewSupplierCreditNote, "orgId" | "id">,
    lines: readonly NewCreditNoteLine[],
    tx?: Tx
  ): Promise<{ ok: true; row: SupplierCreditNote } | { ok: false; reason: "number_taken" | "reference_taken" }>
  findAggregate(orgId: string, id: string, tx?: Tx): Promise<{ row: SupplierCreditNote; lines: SupplierCreditNoteLine[] } | null>
  findDetail(orgId: string, id: string, tx?: Tx): Promise<SupplierCreditNoteDetail | null>
  list(orgId: string, filter: { partyId?: string; receiptId?: string }): Promise<SupplierCreditNoteDetail[]>
  updateHeader(
    orgId: string,
    id: string,
    patch: Partial<Omit<NewSupplierCreditNote, "orgId" | "id">>,
    tx?: Tx
  ): Promise<{ ok: true; row: SupplierCreditNote | null } | { ok: false; reason: "reference_taken" }>
  replaceLines(orgId: string, id: string, lines: readonly NewCreditNoteLine[], tx?: Tx): Promise<void>
  setLineAmounts(orgId: string, lineId: string, patch: { taxAmount: number; lineTotalAmount: number; engineCostAmount: number }, tx?: Tx): Promise<void>
  replaceAllocations(orgId: string, id: string, allocations: readonly { vendorBillId: string; allocatedAmount: number }[], tx?: Tx): Promise<void>
  deleteById(orgId: string, id: string, tx?: Tx): Promise<void>
  /** Locks the receipt's lines (FOR UPDATE), the lock shared with returns, vendor billing and receipt reversal. */
  lockReceipt(orgId: string, receiptId: string, tx: Tx): Promise<boolean>
  loadReturnLines(orgId: string, ids: readonly string[], tx?: Tx): Promise<ReturnLineFacts[]>
  loadBillLines(orgId: string, ids: readonly string[], tx?: Tx): Promise<BillLineFacts[]>
  creditedSoFar(orgId: string, returnLineIds: readonly string[], billLineIds: readonly string[], excludeNoteId: string | null, tx?: Tx): Promise<CreditedSoFar>
  /** POSTED returns with billed lines, with the billed lines' engine cost and what POSTED credit notes cleared. */
  pendingCredits(orgId: string, filter: { partyId?: string }): Promise<PendingCreditRow[]>
  /** Outstanding per bill: total minus POSTED payment allocations minus POSTED credit note allocations. Bill rows are locked. */
  lockBillOutstanding(orgId: string, billIds: readonly string[], tx: Tx): Promise<Map<string, bigint>>
  /** Locks the credit note row (FOR UPDATE) so apply/refund/reverse cannot race on the unapplied amount (#968). */
  lockNote(orgId: string, id: string, tx: Tx): Promise<SupplierCreditNote | null>
  /** The bill an unapplied credit would be applied to (#968). */
  loadBillForApply(orgId: string, billId: string, tx: Tx): Promise<{ id: string; partyId: string; status: string; currency: string } | null>
  /** Adds to (or creates) the allocation of this note to a bill (#968). */
  addAllocation(orgId: string, id: string, vendorBillId: string, allocatedAmount: number, tx: Tx): Promise<void>
  /** The refund journal already posted for an idempotency key, if any (#968). */
  findRefundJournal(orgId: string, sourceId: string, tx: Tx): Promise<{ sourceRef: string | null; amount: number } | null>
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

/** Tax module port (T9): the credited share of each original bill line's snapshot. Optional so tests and orgs without the tax module keep the legacy rate. */
export interface TaxLineReversalPort {
  preview(
    orgId: string,
    shares: readonly { key: string; originalId: string; lineId: string; originalNetMinor: bigint; creditNetMinor: bigint; priorCreditNetMinor?: bigint; priorCreditedTaxMinor?: bigint }[],
    tx?: Tx
  ): Promise<
    | { ok: true; lines: Map<string, { recoverableMinor: bigint; nonRecoverableMinor: bigint; withheldMinor: bigint }>; rows: readonly Record<string, unknown>[] }
    | { ok: false; error: string }
  >
  write(orgId: string, input: { creditId: string; taxDate: string; rows: readonly Record<string, unknown>[] }, tx: Tx): Promise<{ ok: true; written: number } | { ok: false; error: string }>
}

export interface SupplierCreditNoteServiceDeps {
  repository: SupplierCreditNoteRepository
  accounting: AccountingPort
  taxReversal?: TaxLineReversalPort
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
