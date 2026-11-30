import { z } from "@avuny/zod";
import { BankTransferDetailsSchema } from "../entitlement/billing.js";
/** Payments review screen (A5-02): manual transfers wait here until a billing admin confirms or rejects them. */
export const PlatformPaymentErrorCode = {
    PAYMENT_NOT_FOUND: "PAYMENT_NOT_FOUND",
    PAYMENT_NOT_PENDING: "PAYMENT_NOT_PENDING",
    INVOICE_NOT_OPEN: "INVOICE_NOT_OPEN",
    PAYMENT_CURRENCY_MISMATCH: "PAYMENT_CURRENCY_MISMATCH",
    BANK_DETAILS_INVALID: "BANK_DETAILS_INVALID",
};
export const PLATFORM_PAYMENT_STATUSES = [
    "pending",
    "succeeded",
    "failed",
    "rejected",
    "refunded",
];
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
    currency: z.string(),
    transferReference: z.string().nullable(),
    proofFileKey: z.string().nullable(),
    rejectReason: z.string().nullable(),
    reviewedAt: z.string().nullable(),
    createdAt: z.string(),
});
export const PlatformPaymentListQuerySchema = z.object({
    status: z.enum(PLATFORM_PAYMENT_STATUSES).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
});
export const PlatformPaymentListSchema = z.object({
    items: z.array(PlatformPaymentSchema),
});
export const PlatformPaymentParamsSchema = z.object({
    paymentId: z.string().uuid(),
});
export const PlatformConfirmPaymentSchema = z.object({
    note: z.string().trim().min(3).max(500).optional(),
});
export const PlatformRejectPaymentSchema = z.object({
    reason: z.string().trim().min(3).max(500),
});
/** Bank details buyers see when they pay by transfer (setting `billing.bank_transfer`). Null until set. */
export const PlatformBankDetailsSchema = z.object({
    details: BankTransferDetailsSchema.nullable(),
});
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
});
export const PlatformProviderEventListQuerySchema = z.object({
    provider: z.string().max(32).optional(),
    outcome: z
        .enum(["applied", "stale", "unmatched", "ignored", "failed"])
        .optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
});
export const PlatformProviderEventListSchema = z.object({
    items: z.array(PlatformProviderEventSchema),
});
