import { z } from "@avuny/zod"

/** Buyer-side billing (S6 manual bank transfer): overview, checkout, submit a transfer. */

export const BillingErrorCode = {
  PLAN_NOT_FOUND: "PLAN_NOT_FOUND",
  PLAN_NOT_PURCHASABLE: "PLAN_NOT_PURCHASABLE",
  PRICE_NOT_FOUND: "PRICE_NOT_FOUND",
  INVOICE_NOT_FOUND: "INVOICE_NOT_FOUND",
  INVOICE_NOT_OPEN: "INVOICE_NOT_OPEN",
  TRANSFER_ALREADY_SUBMITTED: "TRANSFER_ALREADY_SUBMITTED",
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

export const BillingOverviewSchema = z.object({
  subscription: z
    .object({
      planName: z.string(),
      status: z.string(),
      currentPeriodEnd: z.string().nullable(),
      trialEndsAt: z.string().nullable(),
    })
    .nullable(),
  invoices: z.array(BillingInvoiceSchema),
  /** Null until the platform owner has entered bank details. */
  bankTransfer: BankTransferDetailsSchema.nullable(),
})
export type BillingOverview = z.infer<typeof BillingOverviewSchema>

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
