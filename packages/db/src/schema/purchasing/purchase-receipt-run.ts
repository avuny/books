import { sql } from "drizzle-orm"
import {
  boolean,
  check,
  foreignKey,
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import {
  QUICK_RECEIPT_ERROR_CODE_MAX_LENGTH,
  QUICK_RECEIPT_KEY_MAX_LENGTH,
  QUICK_RECEIPT_KEY_MIN_LENGTH,
  QUICK_RECEIPT_REQUEST_HASH_LENGTH,
  QUICK_RECEIPT_RUN_STATUSES,
  QUICK_RECEIPT_RUN_STEPS,
} from "@avuny/contracts/purchase-receipt"
import { pk, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"
import { users } from "../user/users.js"
import { purchaseOrders } from "./purchase-order.js"
import { purchaseReceipts } from "./purchase-receipt.js"
import { vendorBills } from "./vendor-bill.js"
import { vendorPayments } from "./vendor-payment.js"

export const purchaseReceiptRunStatusEnum = pgEnum(
  "purchase_receipt_run_status",
  QUICK_RECEIPT_RUN_STATUSES
)
export const purchaseReceiptRunStepEnum = pgEnum(
  "purchase_receipt_run_step",
  QUICK_RECEIPT_RUN_STEPS
)

const sqlNum = (n: number) => sql.raw(String(n))

/**
 * PURCHASE_RECEIPT_RUNS: one attempt to receive and pay a purchase order, the server-side record that makes
 * the six browser-driven steps recoverable. Ties the receipt, vendor bill and vendor payment one action
 * creates, and is not a document itself: those three stay the documents they already are.
 * Flow: inserted PROCESSING with the client's idempotency key; `step` is the last step that finished and each
 * finished step stores its document id, so a retry resumes at the first step with no result. COMPLETED when
 * all three documents exist and are posted. FAILED keeps the failed step and error code and can be retried.
 * COMPENSATED only after a terminal failure, once posted documents were reversed by reversal documents
 * (history is never edited or deleted).
 * Integrity: unique idempotency key per organization; composite FKs to the order and each document in the
 * same organization; key, hash and error code lengths checked; failed step present exactly when FAILED.
 * Not expressible here: that the three documents belong to the same action, status transitions (service),
 * and the lease that keeps two tabs from advancing one run at the same time (repository, by updated_at).
 */
export const purchaseReceiptRuns = pgTable(
  "purchase_receipt_runs",
  {
    id: pk(),
    orgId: orgRef(),
    idempotencyKey: text("idempotency_key").notNull(),
    /** SHA-256 of the canonical request. The same key with a different request is a conflict, never a resume. */
    requestHash: text("request_hash").notNull(),
    purchaseOrderId: uuid("purchase_order_id").notNull(),
    /** False when the run only receives and bills, leaving the payment to the ordinary payment screen. */
    paysNow: boolean("pays_now").notNull().default(true),
    /**
     * The request that started the run, as the client sent it. A run is resumed by another tab or after a
     * restart, and the steps need the input that created it: the lines, the supplier invoice number, the
     * method. `request_hash` proves the body has not changed; this column is the body itself.
     */
    request: jsonb("request").$type<Record<string, unknown>>().notNull(),
    status: purchaseReceiptRunStatusEnum("status").notNull().default("PROCESSING"),
    step: purchaseReceiptRunStepEnum("step"),
    failedStep: purchaseReceiptRunStepEnum("failed_step"),
    errorCode: text("error_code"),
    purchaseReceiptId: uuid("purchase_receipt_id"),
    vendorBillId: uuid("vendor_bill_id"),
    vendorPaymentId: uuid("vendor_payment_id"),
    createdBy: uuid("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    ...timestamps(),
  },
  (t) => [
    unique("ux_purchase_receipt_run_org_id").on(t.orgId, t.id),
    uniqueIndex("ux_purchase_receipt_run_org_key").on(t.orgId, t.idempotencyKey),
    foreignKey({
      name: "fk_purchase_receipt_run_order",
      columns: [t.orgId, t.purchaseOrderId],
      foreignColumns: [purchaseOrders.orgId, purchaseOrders.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_purchase_receipt_run_receipt",
      columns: [t.orgId, t.purchaseReceiptId],
      foreignColumns: [purchaseReceipts.orgId, purchaseReceipts.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_purchase_receipt_run_bill",
      columns: [t.orgId, t.vendorBillId],
      foreignColumns: [vendorBills.orgId, vendorBills.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_purchase_receipt_run_payment",
      columns: [t.orgId, t.vendorPaymentId],
      foreignColumns: [vendorPayments.orgId, vendorPayments.id],
    }).onDelete("restrict"),
    check(
      "ck_purchase_receipt_run_key_len",
      sql`char_length(${t.idempotencyKey}) between ${sqlNum(QUICK_RECEIPT_KEY_MIN_LENGTH)} and ${sqlNum(QUICK_RECEIPT_KEY_MAX_LENGTH)}`
    ),
    check(
      "ck_purchase_receipt_run_hash_len",
      sql`char_length(${t.requestHash}) = ${sqlNum(QUICK_RECEIPT_REQUEST_HASH_LENGTH)}`
    ),
    check(
      "ck_purchase_receipt_run_error_len",
      sql`${t.errorCode} is null or char_length(${t.errorCode}) <= ${sqlNum(QUICK_RECEIPT_ERROR_CODE_MAX_LENGTH)}`
    ),
    check(
      "ck_purchase_receipt_run_failed_fields",
      sql`(${t.status} = 'FAILED') = (${t.failedStep} is not null)`
    ),
    index("ix_purchase_receipt_run_status").on(t.orgId, t.status, t.createdAt),
    index("ix_purchase_receipt_run_order").on(
      t.orgId,
      t.purchaseOrderId,
      t.createdAt
    ),
  ]
)
export type PurchaseReceiptRun = typeof purchaseReceiptRuns.$inferSelect
export type NewPurchaseReceiptRun = typeof purchaseReceiptRuns.$inferInsert
