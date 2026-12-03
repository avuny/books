import type {
  ActivityLogAction,
  JournalEntryDto,
  PaymentTermMethod,
  PermissionKey,
  PostBusinessEventInput,
  RoleErrorCode,
  VendorBillErrorCode,
} from "@avuny/contracts"
import type { NewVendorBill, NewVendorBillLine, PurchaseReceiptLine, Tx, VendorBill, VendorBillLine } from "@avuny/db"
import type { Result } from "@avuny/utils"
import type { TaxPort } from "../sales-order/sales-order.types.js"

export type Code = VendorBillErrorCode | RoleErrorCode

export interface VendorBillDetailRow extends VendorBill {
  partyName?: string | null
  /** Applied by posted vendor payments, minor units. */
  paidAmount?: number
  /** Applied by posted supplier credit notes, minor units. */
  creditedAmount?: number
}
export interface VendorBillLineDetailRow extends VendorBillLine {
  purchaseReceiptNumber?: string | null
  itemName?: string | null
  unitSymbol?: string | null
}

export type NewBillLine = Omit<NewVendorBillLine, "orgId" | "id" | "vendorBillId">

/** A posted receipt line with what the bill needs to know about it. */
export interface BillableReceiptLine {
  line: PurchaseReceiptLine
  receipt: { id: string; number: string; status: "DRAFT" | "POSTED" | "REVERSED"; partyId: string; currency: string; purchaseOrderId: string }
  /** Tax rate of the purchase order line the goods were ordered on. */
  taxRateBps: number
  /** Tax code of the purchase order line, null on a legacy line. */
  taxCodeId: string | null
  /** Base quantity already billed on POSTED bills (other than the excluded one). */
  billedBaseQty: string
  /** Base quantity on POSTED returns against the unbilled part. It is no longer billable (spec PR22). */
  returnedUnbilledBaseQty: string
  /** Base quantity on POSTED returns against the billed part. Reversing a bill cannot drop billed below it (PR19a). */
  returnedBilledBaseQty: string
}

export interface VendorBillListFilter {
  status?: "DRAFT" | "POSTED" | "REVERSED"
  partyId?: string
}

export interface ApReportBillRow {
  id: string
  number: string
  supplierInvoiceNumber: string | null
  partyId: string
  partyName: string | null
  currency: string
  invoiceDate: string
  dueDate: string
  total: string
  paid: string
  /** Applied by posted supplier credit notes. */
  credited: string
}

export interface StatementSource {
  partyName: string | null
  currency: string | null
  rows: { kind: "BILL" | "PAYMENT" | "CREDIT_NOTE"; date: string; number: string; reference: string | null; amount: string }[]
}

export interface VendorBillRepository {
  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>
  maxNumberSuffix(orgId: string, tx?: Tx): Promise<number>
  insertAggregate(
    orgId: string,
    values: Omit<NewVendorBill, "orgId" | "id">,
    lines: readonly NewBillLine[],
    tx?: Tx
  ): Promise<{ ok: true; row: VendorBill } | { ok: false; reason: "number_taken" | "duplicate_invoice" }>
  findAggregate(orgId: string, id: string, tx?: Tx): Promise<{ row: VendorBill; lines: VendorBillLine[] } | null>
  findDetail(orgId: string, id: string, tx?: Tx): Promise<{ row: VendorBillDetailRow; lines: VendorBillLineDetailRow[] } | null>
  list(orgId: string, filter: VendorBillListFilter): Promise<{ row: VendorBillDetailRow; lines: VendorBillLineDetailRow[] }[]>
  updateHeader(
    orgId: string,
    id: string,
    patch: Partial<Omit<NewVendorBill, "orgId" | "id">>,
    tx?: Tx
  ): Promise<{ ok: true } | { ok: false; reason: "duplicate_invoice" }>
  replaceLines(orgId: string, id: string, lines: readonly NewBillLine[], tx?: Tx): Promise<{ id: string; lineNo: number }[]>
  deleteById(orgId: string, id: string, tx?: Tx): Promise<void>
  /** True when a posted vendor payment is applied to this bill. */
  hasPostedPayments(orgId: string, id: string, tx?: Tx): Promise<boolean>
  /** True when a POSTED supplier credit note has an allocation on the bill. */
  hasCreditNoteAllocations(orgId: string, id: string, tx?: Tx): Promise<boolean>
  /**
   * Receipt lines with their receipt, ordered tax rate and the quantity already billed on posted bills.
   * `lock` takes a row lock on the receipt lines so two bills cannot over-bill the same goods concurrently.
   */
  loadReceiptLines(
    orgId: string,
    lineIds: readonly string[],
    opts: { excludeBillId?: string; lock?: boolean },
    tx?: Tx
  ): Promise<BillableReceiptLine[]>
  /** Posted bills with what has been paid on them (posted payments only). */
  postedBillsWithPaid(orgId: string, partyId?: string): Promise<ApReportBillRow[]>
  /** Every posted bill and posted payment of one supplier, for the statement. */
  statementSource(orgId: string, partyId: string): Promise<StatementSource | null>
  /** Credits less debits on a system account over POSTED and REVERSED entries (a reversal entry nets its original). */
  ledgerCreditBalance(orgId: string, systemKey: string): Promise<string>
  /** Posted receipt value less the received value cleared by posted bills. */
  openReceiptValue(orgId: string): Promise<string>
  /** Total of POSTED credit notes not applied to any bill: supplier credit that the bill subledger does not show. */
  unappliedCreditTotal(orgId: string): Promise<string>
  /** Unbilled accepted lines of one receipt, for create-from-receipt. */
  loadReceiptForBilling(orgId: string, receiptId: string, tx?: Tx): Promise<BillableReceiptLine[]>
}

export interface SupplierPort {
  assertActiveVendor(
    orgId: string,
    partyId: string,
    tx?: Tx
  ): Promise<{ ok: true } | { ok: false; reason: "party_not_found" | "party_not_vendor" | "party_inactive" }>
}

export interface PaymentTermRef {
  id: string
  name: string
  method: PaymentTermMethod
  days: number
  isActive: boolean
}
export interface PaymentTermPort {
  getDefault(orgId: string): Promise<PaymentTermRef | null>
  get(orgId: string, id: string, tx?: Tx): Promise<PaymentTermRef | null>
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

/** Document quota port (DOCUMENT-QUOTAS.md). Runs inside the creating transaction. */
export interface DocumentQuotaPort {
  consume(
    tx: Tx,
    input: { orgId: string; documentId: string; createdAt?: Date }
  ): Promise<{ ok: true } | { ok: false; limit: number; used: number }>
}

export interface VendorBillServiceDeps {
  /** Optional so unit tests without a database can omit it. Production wiring always sets it. */
  quota?: DocumentQuotaPort
  repository: VendorBillRepository
  suppliers: SupplierPort
  paymentTerms: PaymentTermPort
  accounting: AccountingPort
  /** Optional so tests and orgs without the tax module keep the legacy rate-in-basis-points path. */
  tax?: TaxPort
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
