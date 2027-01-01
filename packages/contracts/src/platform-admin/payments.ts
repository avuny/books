import { z } from "@avuny/zod"
import {
  BankTransferDetailsSchema,
  LegalDetailsSchema,
} from "../entitlement/billing.js"

/** Payments review screen (A5-02): manual transfers wait here until a billing admin confirms or rejects them. */

export const PlatformPaymentErrorCode = {
  PAYMENT_NOT_FOUND: "PAYMENT_NOT_FOUND",
  PAYMENT_NOT_PENDING: "PAYMENT_NOT_PENDING",
  INVOICE_NOT_OPEN: "INVOICE_NOT_OPEN",
  INVOICE_NOT_FOUND: "INVOICE_NOT_FOUND",
  INVOICE_HAS_PENDING_PAYMENT: "INVOICE_HAS_PENDING_PAYMENT",
  PAYMENT_CURRENCY_MISMATCH: "PAYMENT_CURRENCY_MISMATCH",
  PAYMENT_NOT_REFUNDABLE: "PAYMENT_NOT_REFUNDABLE",
  REFUND_KEY_REUSED: "REFUND_KEY_REUSED",
  REFUND_AMOUNT_INVALID: "REFUND_AMOUNT_INVALID",
  EVENT_NOT_FOUND: "EVENT_NOT_FOUND",
  EVENT_NOT_REPLAYABLE: "EVENT_NOT_REPLAYABLE",
  BANK_DETAILS_INVALID: "BANK_DETAILS_INVALID",
  INVALID_CURSOR: "INVALID_CURSOR",
} as const
export type PlatformPaymentErrorCode =
  (typeof PlatformPaymentErrorCode)[keyof typeof PlatformPaymentErrorCode]

export const PLATFORM_PAYMENT_STATUSES = [
  "pending",
  "succeeded",
  "failed",
  "rejected",
  "refunded",
] as const

export const PlatformPaymentSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  orgName: z.string(),
  orgCode: z.string(),
  invoiceId: z.string().uuid(),
  invoiceNumber: z.string().nullable(),
  provider: z.string(),
  status: z.enum(PLATFORM_PAYMENT_STATUSES),
  amountMinor: z.number().int(),
  /** Refunded so far, in `currency` minor units. Partial refunds add up here (#2139). */
  refundedMinor: z.number().int().nonnegative(),
  currency: z.string(),
  transferReference: z.string().nullable(),
  proofFileKey: z.string().nullable(),
  rejectReason: z.string().nullable(),
  /**
   * What the gateway said when it failed the payment (`payments.meta.providerFailure.reason`),
   * bounded and stripped of credentials before it is stored (A5-01a).
   */
  failureReason: z.string().max(300).nullable(),
  /** When the gateway reported the failure, ISO. */
  failedAt: z.string().nullable(),
  refundReason: z.string().nullable(),
  refundedAt: z.string().nullable(),
  reviewedAt: z.string().nullable(),
  createdAt: z.string(),
})
export type PlatformPayment = z.infer<typeof PlatformPaymentSchema>

export const PlatformPaymentListQuerySchema = z.object({
  status: z.enum(PLATFORM_PAYMENT_STATUSES).optional(),
  /** Organization name or code, matched case-insensitively. */
  search: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  /** Keyset cursor from the previous page; PA-R13: lists page server-side, never unbounded. */
  cursor: z.string().max(200).optional(),
})
export type PlatformPaymentListQuery = z.infer<
  typeof PlatformPaymentListQuerySchema
>

export const PlatformPaymentListSchema = z.object({
  items: z.array(PlatformPaymentSchema),
  /** Pass back as `cursor` for the next page; null on the last page. */
  nextCursor: z.string().nullable(),
})
export type PlatformPaymentList = z.infer<typeof PlatformPaymentListSchema>

export const PlatformPaymentParamsSchema = z.object({
  paymentId: z.string().uuid(),
})

export const PlatformConfirmPaymentSchema = z.object({
  note: z.string().trim().min(3).max(500).optional(),
})
export type PlatformConfirmPayment = z.infer<
  typeof PlatformConfirmPaymentSchema
>

export const PlatformRejectPaymentSchema = z.object({
  reason: z.string().trim().min(3).max(500),
})
export type PlatformRejectPayment = z.infer<typeof PlatformRejectPaymentSchema>

/** Invoice list and void (A5-04). Void only applies to an open invoice with no money against it. */
export const PLATFORM_INVOICE_STATUSES = [
  "draft",
  "open",
  "paid",
  "void",
  "uncollectible",
] as const

export const PlatformInvoiceSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  orgName: z.string(),
  orgCode: z.string(),
  number: z.string().nullable(),
  status: z.enum(PLATFORM_INVOICE_STATUSES),
  currency: z.string(),
  subtotalMinor: z.number().int(),
  taxMinor: z.number().int(),
  totalMinor: z.number().int(),
  amountPaidMinor: z.number().int(),
  provider: z.string().nullable(),
  issuedAt: z.string().nullable(),
  dueAt: z.string().nullable(),
  paidAt: z.string().nullable(),
  voidedAt: z.string().nullable(),
  createdAt: z.string(),
})
export type PlatformInvoice = z.infer<typeof PlatformInvoiceSchema>

export const PlatformInvoiceListQuerySchema = z.object({
  status: z.enum(PLATFORM_INVOICE_STATUSES).optional(),
  orgId: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
})
export type PlatformInvoiceListQuery = z.infer<
  typeof PlatformInvoiceListQuerySchema
>

export const PlatformInvoiceListSchema = z.object({
  items: z.array(PlatformInvoiceSchema),
})
export type PlatformInvoiceList = z.infer<typeof PlatformInvoiceListSchema>

export const PlatformInvoiceParamsSchema = z.object({
  invoiceId: z.string().uuid(),
})

export const PlatformVoidInvoiceSchema = z.object({
  reason: z.string().trim().min(3).max(500),
})
export type PlatformVoidInvoice = z.infer<typeof PlatformVoidInvoiceSchema>

/** CSV export of payments or invoices (A5-05). The file comes back as text, the screen saves it. */
export const PlatformBillingExportQuerySchema = z.object({
  kind: z.enum(["payments", "invoices"]),
  status: z.string().max(32).optional(),
  limit: z.coerce.number().int().min(1).max(5000).default(5000),
})
export type PlatformBillingExportQuery = z.infer<
  typeof PlatformBillingExportQuerySchema
>

export const PlatformBillingExportSchema = z.object({
  fileName: z.string(),
  contentType: z.string(),
  rowCount: z.number().int(),
  content: z.string(),
})
export type PlatformBillingExport = z.infer<typeof PlatformBillingExportSchema>

/** Money totals per currency; amounts in minor units, never mixed across currencies. */
export const PlatformMoneyTotalSchema = z.object({
  currency: z.string(),
  count: z.number().int(),
  totalMinor: z.number().int(),
})
export const PlatformBillingMetricsSchema = z.object({
  generatedAt: z.string(),
  subscriptionsByStatus: z.record(z.string(), z.number().int()),
  pendingPayments: z.number().int(),
  openInvoices: z.array(PlatformMoneyTotalSchema),
  paidLast30Days: z.array(PlatformMoneyTotalSchema),
  refundedLast30Days: z.array(PlatformMoneyTotalSchema),
})
export type PlatformBillingMetrics = z.infer<
  typeof PlatformBillingMetricsSchema
>

/** Bank details buyers see when they pay by transfer (setting `billing.bank_transfer`). Null until set. */
export const PlatformBankDetailsSchema = z.object({
  details: BankTransferDetailsSchema.nullable(),
})
export type PlatformBankDetails = z.infer<typeof PlatformBankDetailsSchema>

/** Legal details printed on buyer receipts (setting `billing.legal_details`). */
export const PlatformLegalDetailsSchema = z.object({
  details: LegalDetailsSchema,
})
export type PlatformLegalDetails = z.infer<typeof PlatformLegalDetailsSchema>

/** Gateway event ledger viewer (A5-03). Read-only; payloads are redacted (PA-R11). */
export const PlatformProviderEventSchema = z.object({
  id: z.string().uuid(),
  provider: z.string(),
  eventId: z.string(),
  type: z.string(),
  outcome: z.string().nullable(),
  error: z.string().nullable(),
  receivedAt: z.string(),
  processedAt: z.string().nullable(),
  payload: z.record(z.string(), z.unknown()),
})
export type PlatformProviderEvent = z.infer<typeof PlatformProviderEventSchema>

export const PlatformProviderEventParamsSchema = z.object({
  eventId: z.string().uuid(),
})

export const PlatformProviderEventListQuerySchema = z.object({
  provider: z.string().max(32).optional(),
  outcome: z
    .enum(["applied", "stale", "unmatched", "ignored", "failed"])
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
})
export type PlatformProviderEventListQuery = z.infer<
  typeof PlatformProviderEventListQuerySchema
>

export const PlatformProviderEventListSchema = z.object({
  items: z.array(PlatformProviderEventSchema),
})
export type PlatformProviderEventList = z.infer<
  typeof PlatformProviderEventListSchema
>

/**
 * Record a refund (A5-01, PA-R12). Ledger only: the payment's `refunded_minor` grows by the amount
 * and the admin, reason and key are kept against it. No gateway call is made and the subscription is
 * not changed; the money is returned outside the app (bank or gateway dashboard). The client key
 * makes a retry safe, and a partial refund leaves the payment `succeeded` until the sum reaches the
 * amount taken (#2139).
 */
export const PlatformRefundPaymentSchema = z.object({
  reason: z.string().trim().min(3).max(500),
  idempotencyKey: z.string().trim().min(8).max(100),
  /** Minor units to refund; omit to refund everything still refundable. */
  amountMinor: z.number().int().positive().optional(),
})
export type PlatformRefundPayment = z.infer<typeof PlatformRefundPaymentSchema>
