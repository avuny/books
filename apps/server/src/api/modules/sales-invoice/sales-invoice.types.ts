import type {
  ActivityLogAction,
  JournalEntryDto,
  PaymentTermMethod,
  PermissionKey,
  PostBusinessEventInput,
  RoleErrorCode,
  SalesInvoiceErrorCode,
} from "@avuny/contracts"
import type {
  NewSalesInvoice,
  NewSalesInvoiceLine,
  SalesDeliveryLine,
  SalesInvoice,
  SalesInvoiceLine,
  SalesOrderLine,
  Tx,
} from "@avuny/db"
import type { Result } from "@avuny/utils"
import type { CustomerPort, TaxPort } from "../sales-order/sales-order.types.js"

export type Code = SalesInvoiceErrorCode | RoleErrorCode

export interface SalesInvoiceDetailRow extends SalesInvoice {
  salesOrderNumber?: string | null
  /** Applied by posted customer payments, minor units. */
  paidAmount?: number
  creditedAmount?: number
}
export interface SalesInvoiceLineDetailRow extends SalesInvoiceLine {
  salesDeliveryNumber?: string | null
  itemName?: string | null
  unitSymbol?: string | null
}

export type NewInvoiceLine = Omit<NewSalesInvoiceLine, "orgId" | "id" | "salesInvoiceId">

/** A delivery line with what the invoice needs to know about it and the order line it came from. */
export interface InvoiceableDeliveryLine {
  line: SalesDeliveryLine
  delivery: { id: string; number: string; status: "DRAFT" | "POSTED" | "REVERSED"; partyId: string; currency: string; salesOrderId: string }
  orderLine: SalesOrderLine
  /** Base quantity already invoiced on POSTED invoices (other than the excluded one). */
  invoicedBaseQty: string
}

/** An invoiceable delivery line with display names, for the order-level picker. */
export interface InvoiceableOrderLine extends InvoiceableDeliveryLine {
  itemName: string | null
  unitSymbol: string | null
}

export interface SalesInvoiceListFilter {
  status?: "DRAFT" | "POSTED" | "REVERSED"
  partyId?: string
  salesOrderId?: string
}

export interface PostedInvoiceWithPaid {
  id: string
  number: string
  partyId: string
  partyName: string | null
  currency: string
  invoiceDate: string
  dueDate: string
  total: string
  paid: string
}

export interface CustomerStatementSource {
  partyName: string | null
  currency: string | null
  rows: { kind: "INVOICE" | "PAYMENT" | "CREDIT_NOTE"; date: string; number: string; reference: string | null; amount: string }[]
}

export interface SalesInvoiceRepository {
  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>
  /** The next invoice number for this organization, taken atomically (#2145). */
  nextNumber(orgId: string, tx?: Tx): Promise<number>
  insertAggregate(
    orgId: string,
    values: Omit<NewSalesInvoice, "orgId">,
    lines: readonly NewInvoiceLine[],
    tx?: Tx
  ): Promise<{ ok: true; row: SalesInvoice } | { ok: false; reason: "number_taken" }>
  findAggregate(orgId: string, id: string, tx?: Tx): Promise<{ row: SalesInvoice; lines: SalesInvoiceLine[] } | null>
  findDetail(
    orgId: string,
    id: string,
    tx?: Tx
  ): Promise<{ row: SalesInvoiceDetailRow; lines: SalesInvoiceLineDetailRow[] } | null>
  list(orgId: string, filter: SalesInvoiceListFilter): Promise<{ row: SalesInvoiceDetailRow; lines: SalesInvoiceLineDetailRow[] }[]>
  updateHeader(orgId: string, id: string, patch: Partial<Omit<NewSalesInvoice, "orgId" | "id">>, tx?: Tx): Promise<void>
  replaceLines(orgId: string, id: string, lines: readonly NewInvoiceLine[], tx?: Tx): Promise<{ id: string; lineNo: number }[]>
  deleteById(orgId: string, id: string, tx?: Tx): Promise<void>
  /** Every posted invoice with what posted payments have applied to it (AR aging, reconciliation). */
  postedInvoicesWithPaid(orgId: string): Promise<PostedInvoiceWithPaid[]>
  /** Every posted invoice and posted payment of one customer, for the statement. Null when the party does not exist. */
  statementSource(orgId: string, partyId: string): Promise<CustomerStatementSource | null>
  /** Debits less credits on the account with this system key, over posted and reversed journals. */
  ledgerDebitBalance(orgId: string, systemKey: string): Promise<string>
  /** True when a posted credit note is applied to this invoice. */
  hasPostedCreditNotes(orgId: string, id: string, tx?: Tx): Promise<boolean>
  /** True when a posted customer payment is applied to this invoice. */
  hasPostedPayments(orgId: string, id: string, tx?: Tx): Promise<boolean>
  /**
   * Delivery lines with their delivery, order line and the quantity already invoiced on posted invoices.
   * `lock` takes a row lock on the delivery lines so two invoices cannot over-invoice the same goods concurrently.
   */
  loadDeliveryLines(
    orgId: string,
    lineIds: readonly string[],
    opts: { excludeInvoiceId?: string; lock?: boolean },
    tx?: Tx
  ): Promise<InvoiceableDeliveryLine[]>
  /** Every line of one delivery, for create-from-delivery. */
  loadDeliveryForInvoicing(orgId: string, deliveryId: string, tx?: Tx): Promise<InvoiceableDeliveryLine[]>
  /** Every line of every POSTED delivery of one order, with names and the quantity already invoiced. */
  loadOrderForInvoicing(orgId: string, salesOrderId: string, tx?: Tx): Promise<InvoiceableOrderLine[]>
  /** Current display name of a customer, for the invoice snapshot. */
  customerName(orgId: string, partyId: string, tx?: Tx): Promise<string | null>
  /** Sales order header facts the invoice needs. */
  findOrder(
    orgId: string,
    salesOrderId: string,
    tx?: Tx
  ): Promise<{ id: string; number: string; partyId: string; currency: string; status: string } | null>
}

export interface OrderCountersPort {
  lockLines(orgId: string, id: string, tx: Tx): Promise<SalesOrderLine[]>
  setLineCounters(orgId: string, lineId: string, counters: { invoicedBaseQty?: string }, tx?: Tx): Promise<void>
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

/** What the sales receipt flow needs from the customer payment service. */
export interface ReceiptPaymentPort {
  create(actorId: string, orgId: string, input: any, opts?: { skipQuota?: boolean }): Promise<Result<any, any>>
  post(actorId: string, orgId: string, id: string): Promise<Result<any, any>>
  delete(actorId: string, orgId: string, id: string): Promise<Result<any, any>>
}

/** Document quota port (DOCUMENT-QUOTAS.md). Runs inside the creating transaction. */
export interface DocumentQuotaPort {
  consume(
    tx: Tx,
    input: { orgId: string; documentId: string; createdAt?: Date }
  ): Promise<{ ok: true } | { ok: false; limit: number; used: number }>
}

export interface SalesInvoiceServiceDeps {
  /** Optional so unit tests without a database can omit it. Production wiring always sets it. */
  quota?: DocumentQuotaPort
  /** Optional: only the sales receipt flow uses it. */
  payments?: ReceiptPaymentPort
  repository: SalesInvoiceRepository
  orders: OrderCountersPort
  customers: CustomerPort
  paymentTerms: PaymentTermPort
  accounting: AccountingPort
  /** Optional so tests and orgs without the tax module keep the legacy rate path. */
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
