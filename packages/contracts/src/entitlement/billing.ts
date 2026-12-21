import { z } from "@avuny/zod"

/** Buyer-side billing (S6 manual bank transfer): overview, checkout, submit a transfer. */

export const BillingErrorCode = {
  PLAN_NOT_FOUND: "PLAN_NOT_FOUND",
  PLAN_NOT_PURCHASABLE: "PLAN_NOT_PURCHASABLE",
  PRICE_NOT_FOUND: "PRICE_NOT_FOUND",
  INVOICE_NOT_FOUND: "INVOICE_NOT_FOUND",
  INVOICE_NOT_OPEN: "INVOICE_NOT_OPEN",
  TRANSFER_ALREADY_SUBMITTED: "TRANSFER_ALREADY_SUBMITTED",
  GATEWAY_UNAVAILABLE: "GATEWAY_UNAVAILABLE",
  NO_LIVE_SUBSCRIPTION: "NO_LIVE_SUBSCRIPTION",
  INVALID_TRANSITION: "INVALID_TRANSITION",
} as const
export type BillingErrorCode =
  (typeof BillingErrorCode)[keyof typeof BillingErrorCode]

/** Where buyers send the money. Stored as the `billing.bank_transfer` platform setting. */
export const BankTransferDetailsSchema = z.object({
  bankName: z.string().trim().min(1).max(120),
  accountName: z.string().trim().min(1).max(120),
  accountNumber: z.string().trim().min(1).max(60),
  iban: z.string().trim().max(60).optional(),
  swift: z.string().trim().max(20).optional(),
  instructions: z.string().trim().max(500).optional(),
})
export type BankTransferDetails = z.infer<typeof BankTransferDetailsSchema>

/** The platform's legal details printed on receipts. Stored as the `billing.legal_details` platform setting. Every field is optional; nothing is invented when empty. */
export const LegalDetailsSchema = z.object({
  legalName: z.string().trim().max(160).optional(),
  taxNumber: z.string().trim().max(60).optional(),
  address: z.string().trim().max(400).optional(),
  email: z.string().trim().max(160).optional(),
  phone: z.string().trim().max(40).optional(),
  footerNote: z.string().trim().max(500).optional(),
})
export type LegalDetails = z.infer<typeof LegalDetailsSchema>

export const BillingInvoiceSchema = z.object({
  id: z.string().uuid(),
  number: z.string().nullable(),
  status: z.enum(["draft", "open", "paid", "void", "uncollectible"]),
  currency: z.string(),
  totalMinor: z.number().int(),
  amountPaidMinor: z.number().int(),
  planName: z.string().nullable(),
  issuedAt: z.string().nullable(),
  dueAt: z.string().nullable(),
  paidAt: z.string().nullable(),
  /** Latest transfer on this invoice: pending, succeeded or rejected (with the reason). */
  transferStatus: z.enum(["pending", "succeeded", "rejected"]).nullable(),
  transferRejectReason: z.string().nullable(),
})
export type BillingInvoice = z.infer<typeof BillingInvoiceSchema>

/**
 * A gateway the buyer can pay through, already filtered to their country.
 * `currencies` is what the gateway accepts (empty means any): the billing
 * currency is the buyer's choice among the priced currencies a gateway
 * accepts, never forced to the organisation's own currency (#1546), so an
 * organisation whose currency has no plan prices can still upgrade paying
 * in another currency.
 */
export const BillingProviderSchema = z.object({
  code: z.string(),
  name: z.string(),
  kind: z.enum(["redirect", "manual_transfer"]),
  currencies: z.array(z.string()),
})
export type BillingProvider = z.infer<typeof BillingProviderSchema>

export const BillingOverviewSchema = z.object({
  subscription: z
    .object({
      /** The plan this subscription is on, so the plan grid can mark that card current (#1924). */
      planId: z.string().uuid(),
      planName: z.string(),
      status: z.string(),
      currentPeriodEnd: z.string().nullable(),
      trialEndsAt: z.string().nullable(),
      /**
       * When a trial lapsed without payment (#1922). Set on the `trial_ended` transition, and the one
       * field that separates a lapsed trial - read only whatever the organisation's size (#188) - from a
       * cancelled paid plan, which is read only only when it exceeds the default plan.
       */
      trialLapsedAt: z.string().nullable(),
      /** When the grace period ends for a past_due subscription (from the admin-set grace days). Null otherwise. */
      graceEndsAt: z.string().nullable(),
      /** True once the buyer asked to cancel: access continues until `currentPeriodEnd`. */
      cancelAtPeriodEnd: z.boolean(),
    })
    .nullable(),
  invoices: z.array(BillingInvoiceSchema),
  /** Null until the platform owner has entered bank details. */
  bankTransfer: BankTransferDetailsSchema.nullable(),
  /** Gateways switched on in the admin app for this buyer, in the admin's order. */
  providers: z.array(BillingProviderSchema),
})
export type BillingOverview = z.infer<typeof BillingOverviewSchema>

/** Receipt for a paid invoice. The seller block is the platform's legal details and may be empty. */
export const BillingReceiptSchema = z.object({
  number: z.string().nullable(),
  currency: z.string(),
  subtotalMinor: z.number().int(),
  taxMinor: z.number().int(),
  totalMinor: z.number().int(),
  amountPaidMinor: z.number().int(),
  issuedAt: z.string().nullable(),
  paidAt: z.string().nullable(),
  planName: z.string().nullable(),
  paymentMethod: z.string().nullable(),
  paymentReference: z.string().nullable(),
  buyer: z.object({ name: z.string(), code: z.string() }),
  seller: LegalDetailsSchema,
  lines: z.array(
    z.object({
      description: z.string(),
      quantity: z.number().int(),
      unitAmountMinor: z.number().int(),
      amountMinor: z.number().int(),
    })
  ),
})
export type BillingReceipt = z.infer<typeof BillingReceiptSchema>

export const BillingOrgParamsSchema = z.object({ orgId: z.string().uuid() })
export const BillingInvoiceParamsSchema = z.object({
  orgId: z.string().uuid(),
  invoiceId: z.string().uuid(),
})

export const TransferCheckoutBodySchema = z.object({
  planId: z.string().uuid(),
  currency: z.string().length(3),
  interval: z.enum(["monthly", "yearly"]),
})
export type TransferCheckoutBody = z.infer<typeof TransferCheckoutBodySchema>

export const TransferCheckoutResultSchema = z.object({
  invoice: BillingInvoiceSchema,
  bankTransfer: BankTransferDetailsSchema.nullable(),
})

export const SubmitTransferBodySchema = z.object({
  reference: z.string().trim().min(3).max(120),
  /** Link to a photo or PDF of the transfer slip (file upload comes with the storage bucket). */
  proofUrl: z.string().trim().url().max(500).optional(),
})
export type SubmitTransferBody = z.infer<typeof SubmitTransferBodySchema>

export const GatewayCheckoutBodySchema = z.object({
  planId: z.string().uuid(),
  currency: z.string().length(3),
  interval: z.enum(["monthly", "yearly"]),
  /** Gateway code from the overview's `providers`. */
  provider: z.string().min(2).max(32),
})
export type GatewayCheckoutBody = z.infer<typeof GatewayCheckoutBodySchema>

export const GatewayCheckoutResultSchema = z.object({
  invoice: BillingInvoiceSchema,
  /** Send the buyer here. Access starts when the gateway confirms the payment. */
  redirectUrl: z.string().url(),
})

/** A plan the buyer can pick, with its active prices from the published version. */
export const BillingPlanSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  name: z.string(),
  tier: z.number().int(),
  prices: z.array(
    z.object({
      currency: z.string(),
      interval: z.enum(["monthly", "yearly"]),
      amountMinor: z.number().int(),
    })
  ),
})
export type BillingPlan = z.infer<typeof BillingPlanSchema>
export const BillingPlanListSchema = z.object({
  plans: z.array(BillingPlanSchema),
})
