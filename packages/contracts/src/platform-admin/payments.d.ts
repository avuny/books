import { z } from "@avuny/zod";
/** Payments review screen (A5-02): manual transfers wait here until a billing admin confirms or rejects them. */
export declare const PlatformPaymentErrorCode: {
    readonly PAYMENT_NOT_FOUND: "PAYMENT_NOT_FOUND";
    readonly PAYMENT_NOT_PENDING: "PAYMENT_NOT_PENDING";
    readonly INVOICE_NOT_OPEN: "INVOICE_NOT_OPEN";
    readonly PAYMENT_CURRENCY_MISMATCH: "PAYMENT_CURRENCY_MISMATCH";
    readonly BANK_DETAILS_INVALID: "BANK_DETAILS_INVALID";
};
export type PlatformPaymentErrorCode = (typeof PlatformPaymentErrorCode)[keyof typeof PlatformPaymentErrorCode];
export declare const PLATFORM_PAYMENT_STATUSES: readonly ["pending", "succeeded", "failed", "rejected", "refunded"];
export declare const PlatformPaymentSchema: z.ZodObject<{
    id: z.ZodString;
    orgId: z.ZodString;
    orgName: z.ZodString;
    orgCode: z.ZodString;
    invoiceId: z.ZodString;
    invoiceNumber: z.ZodNullable<z.ZodString>;
    provider: z.ZodString;
    status: z.ZodEnum<{
        rejected: "rejected";
        pending: "pending";
        succeeded: "succeeded";
        failed: "failed";
        refunded: "refunded";
    }>;
    amountMinor: z.ZodNumber;
    currency: z.ZodString;
    transferReference: z.ZodNullable<z.ZodString>;
    proofFileKey: z.ZodNullable<z.ZodString>;
    rejectReason: z.ZodNullable<z.ZodString>;
    reviewedAt: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
}, z.core.$strip>;
export type PlatformPayment = z.infer<typeof PlatformPaymentSchema>;
export declare const PlatformPaymentListQuerySchema: z.ZodObject<{
    status: z.ZodOptional<z.ZodEnum<{
        rejected: "rejected";
        pending: "pending";
        succeeded: "succeeded";
        failed: "failed";
        refunded: "refunded";
    }>>;
    limit: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
}, z.core.$strip>;
export type PlatformPaymentListQuery = z.infer<typeof PlatformPaymentListQuerySchema>;
export declare const PlatformPaymentListSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        orgId: z.ZodString;
        orgName: z.ZodString;
        orgCode: z.ZodString;
        invoiceId: z.ZodString;
        invoiceNumber: z.ZodNullable<z.ZodString>;
        provider: z.ZodString;
        status: z.ZodEnum<{
            rejected: "rejected";
            pending: "pending";
            succeeded: "succeeded";
            failed: "failed";
            refunded: "refunded";
        }>;
        amountMinor: z.ZodNumber;
        currency: z.ZodString;
        transferReference: z.ZodNullable<z.ZodString>;
        proofFileKey: z.ZodNullable<z.ZodString>;
        rejectReason: z.ZodNullable<z.ZodString>;
        reviewedAt: z.ZodNullable<z.ZodString>;
        createdAt: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type PlatformPaymentList = z.infer<typeof PlatformPaymentListSchema>;
export declare const PlatformPaymentParamsSchema: z.ZodObject<{
    paymentId: z.ZodString;
}, z.core.$strip>;
export declare const PlatformConfirmPaymentSchema: z.ZodObject<{
    note: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type PlatformConfirmPayment = z.infer<typeof PlatformConfirmPaymentSchema>;
export declare const PlatformRejectPaymentSchema: z.ZodObject<{
    reason: z.ZodString;
}, z.core.$strip>;
export type PlatformRejectPayment = z.infer<typeof PlatformRejectPaymentSchema>;
/** Bank details buyers see when they pay by transfer (setting `billing.bank_transfer`). Null until set. */
export declare const PlatformBankDetailsSchema: z.ZodObject<{
    details: z.ZodNullable<z.ZodObject<{
        bankName: z.ZodString;
        accountName: z.ZodString;
        accountNumber: z.ZodString;
        iban: z.ZodOptional<z.ZodString>;
        swift: z.ZodOptional<z.ZodString>;
        instructions: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type PlatformBankDetails = z.infer<typeof PlatformBankDetailsSchema>;
/** Gateway event ledger viewer (A5-03). Read-only; payloads are redacted (PA-R11). */
export declare const PlatformProviderEventSchema: z.ZodObject<{
    id: z.ZodString;
    provider: z.ZodString;
    eventId: z.ZodString;
    type: z.ZodString;
    outcome: z.ZodNullable<z.ZodString>;
    error: z.ZodNullable<z.ZodString>;
    receivedAt: z.ZodString;
    processedAt: z.ZodNullable<z.ZodString>;
    payload: z.ZodRecord<z.ZodString, z.ZodUnknown>;
}, z.core.$strip>;
export type PlatformProviderEvent = z.infer<typeof PlatformProviderEventSchema>;
export declare const PlatformProviderEventListQuerySchema: z.ZodObject<{
    provider: z.ZodOptional<z.ZodString>;
    outcome: z.ZodOptional<z.ZodEnum<{
        stale: "stale";
        failed: "failed";
        applied: "applied";
        unmatched: "unmatched";
        ignored: "ignored";
    }>>;
    limit: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
}, z.core.$strip>;
export type PlatformProviderEventListQuery = z.infer<typeof PlatformProviderEventListQuerySchema>;
export declare const PlatformProviderEventListSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        provider: z.ZodString;
        eventId: z.ZodString;
        type: z.ZodString;
        outcome: z.ZodNullable<z.ZodString>;
        error: z.ZodNullable<z.ZodString>;
        receivedAt: z.ZodString;
        processedAt: z.ZodNullable<z.ZodString>;
        payload: z.ZodRecord<z.ZodString, z.ZodUnknown>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type PlatformProviderEventList = z.infer<typeof PlatformProviderEventListSchema>;
//# sourceMappingURL=payments.d.ts.map