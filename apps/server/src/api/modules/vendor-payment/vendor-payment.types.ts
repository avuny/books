import type {
  ActivityLogAction,
  JournalEntryDto,
  PermissionKey,
  PostBusinessEventInput,
  RoleErrorCode,
  VendorPaymentAllocationInput,
  VendorPaymentErrorCode,
} from "@avuny/contracts"
import type {
  NewVendorPayment,
  NewVendorPaymentAllocation,
  Tx,
  VendorBill,
  VendorPayment,
  VendorPaymentAllocation,
} from "@avuny/db"
import type { Result } from "@avuny/utils"

export type Code = VendorPaymentErrorCode | RoleErrorCode

export interface VendorPaymentDetailRow extends VendorPayment {
  partyName?: string | null
}
export interface VendorPaymentAllocationDetailRow extends VendorPaymentAllocation {
  vendorBillNumber?: string | null
  supplierInvoiceNumber?: string | null
}

export type NewAllocation = Omit<NewVendorPaymentAllocation, "orgId" | "id" | "vendorPaymentId">

/** A bill with what is already paid on posted payments (other than the excluded one). */
export interface PayableBill {
  bill: VendorBill
  paidAmount: number
  /** Applied by posted supplier credit notes. */
  creditedAmount?: number
}

export interface VendorPaymentListFilter {
  status?: "DRAFT" | "POSTED" | "REVERSED"
  partyId?: string
}

export interface VendorPaymentRepository {
  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>
  maxNumberSuffix(orgId: string, tx?: Tx): Promise<number>
  insertAggregate(
    orgId: string,
    values: Omit<NewVendorPayment, "orgId" | "id">,
    allocations: readonly NewAllocation[],
    tx?: Tx
  ): Promise<{ ok: true; row: VendorPayment } | { ok: false; reason: "number_taken" | "idempotency_taken" }>
  /** The payment already made under this idempotency key, if any. */
  findByIdempotencyKey(orgId: string, key: string, tx?: Tx): Promise<VendorPayment | null>
  /**
   * #1713: the payment already recorded for the same supplier and exactly the same per-bill amounts
   * inside the duplicate window, if any. Reversed payments are excluded — they are no longer money out.
   */
  findDuplicate(
    orgId: string,
    input: { partyId: string; allocations: readonly VendorPaymentAllocationInput[]; since: Date },
    tx?: Tx
  ): Promise<{ row: VendorPayment; allocations: VendorPaymentAllocation[] } | null>
  findAggregate(orgId: string, id: string, tx?: Tx): Promise<{ row: VendorPayment; allocations: VendorPaymentAllocation[] } | null>
  findDetail(
    orgId: string,
    id: string,
    tx?: Tx
  ): Promise<{ row: VendorPaymentDetailRow; allocations: VendorPaymentAllocationDetailRow[] } | null>
  list(
    orgId: string,
    filter: VendorPaymentListFilter
  ): Promise<{ row: VendorPaymentDetailRow; allocations: VendorPaymentAllocationDetailRow[] }[]>
  updateHeader(orgId: string, id: string, patch: Partial<Omit<NewVendorPayment, "orgId" | "id">>, tx?: Tx): Promise<void>
  replaceAllocations(orgId: string, id: string, allocations: readonly NewAllocation[], tx?: Tx): Promise<void>
  deleteById(orgId: string, id: string, tx?: Tx): Promise<void>
  /** `lock` takes a row lock on the bills so two payments cannot overpay the same bill concurrently. */
  loadPayableBills(
    orgId: string,
    billIds: readonly string[],
    opts: { excludePaymentId?: string; lock?: boolean },
    tx?: Tx
  ): Promise<PayableBill[]>
}

export interface SupplierPort {
  assertActiveVendor(
    orgId: string,
    partyId: string,
    tx?: Tx
  ): Promise<{ ok: true } | { ok: false; reason: "party_not_found" | "party_not_vendor" | "party_inactive" }>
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

/** Shared payment-account boundary port (F1 #669): validates a chosen ledger account at draft time. */
export interface PaymentAccountPort {
  validate(
    orgId: string,
    input: { accountId: string; method: "cash" | "bank" }
  ): Promise<{ ok: boolean }>
}

export interface VendorPaymentServiceDeps {
  repository: VendorPaymentRepository
  /** Optional so unit tests without a database can omit it. Production wiring always sets it. */
  quota?: DocumentQuotaPort
  /** Optional so unit tests without a database can omit it. Production wiring always sets it. */
  paymentAccounts?: PaymentAccountPort
  suppliers: SupplierPort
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
