import { z } from "@avuny/zod";
import { type AgingInputBill } from "../vendor-bill/reports.js";
/**
 * Accounts receivable reports. Same bucket rules as AP aging (days past DUE date), so the two reports agree.
 * All amounts are integer minor-unit strings; sums use BigInt.
 */
export declare const AR_AGING_BUCKETS: readonly ["CURRENT", "DAYS_1_30", "DAYS_31_60", "DAYS_61_90", "OVER_90"];
export type ArAgingInputInvoice = AgingInputBill;
/** Groups open invoices by customer and currency into aging buckets. Fully paid invoices are skipped. */
export declare function buildArAging(invoices: readonly ArAgingInputInvoice[], asOf: string): ArAgingResponse;
export declare const reconcileReceivable: (ledger: string, subledger: string) => {
    ledger: string;
    subledger: string;
    difference: string;
    balanced: boolean;
};
export interface CustomerStatementInputRow {
    kind: "INVOICE" | "PAYMENT" | "CREDIT_NOTE";
    date: string;
    number: string;
    reference: string | null;
    /** Positive minor units. An invoice increases what the customer owes, a payment or credit note decreases it. */
    amount: string;
}
/** Orders activity by date (invoices first on the same day) and adds a running balance. */
export declare function buildCustomerStatement(rows: readonly CustomerStatementInputRow[], openingBalance: string): {
    lines: CustomerStatementLine[];
    closingBalance: string;
};
export declare const ArAgingRowSchema: z.ZodObject<{
    partyId: z.ZodString;
    partyName: z.ZodNullable<z.ZodString>;
    currency: z.ZodString;
    buckets: z.ZodObject<{
        CURRENT: z.ZodString;
        DAYS_1_30: z.ZodString;
        DAYS_31_60: z.ZodString;
        DAYS_61_90: z.ZodString;
        OVER_90: z.ZodString;
    }, z.core.$strip>;
    total: z.ZodString;
}, z.core.$strip>;
export declare const ArAgingResponseSchema: z.ZodObject<{
    asOf: z.ZodString;
    rows: z.ZodArray<z.ZodObject<{
        partyId: z.ZodString;
        partyName: z.ZodNullable<z.ZodString>;
        currency: z.ZodString;
        buckets: z.ZodObject<{
            CURRENT: z.ZodString;
            DAYS_1_30: z.ZodString;
            DAYS_31_60: z.ZodString;
            DAYS_61_90: z.ZodString;
            OVER_90: z.ZodString;
        }, z.core.$strip>;
        total: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type ArAgingResponse = z.infer<typeof ArAgingResponseSchema>;
export declare const CustomerStatementQuerySchema: z.ZodObject<{
    partyId: z.ZodString;
    from: z.ZodOptional<z.ZodString>;
    to: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const CustomerStatementLineSchema: z.ZodObject<{
    kind: z.ZodEnum<{
        PAYMENT: "PAYMENT";
        CREDIT_NOTE: "CREDIT_NOTE";
        INVOICE: "INVOICE";
    }>;
    date: z.ZodString;
    number: z.ZodString;
    reference: z.ZodNullable<z.ZodString>;
    charge: z.ZodString;
    payment: z.ZodString;
    balance: z.ZodString;
}, z.core.$strip>;
export type CustomerStatementLine = z.infer<typeof CustomerStatementLineSchema>;
export declare const CustomerStatementResponseSchema: z.ZodObject<{
    partyId: z.ZodString;
    partyName: z.ZodNullable<z.ZodString>;
    currency: z.ZodNullable<z.ZodString>;
    from: z.ZodNullable<z.ZodString>;
    to: z.ZodNullable<z.ZodString>;
    openingBalance: z.ZodString;
    closingBalance: z.ZodString;
    lines: z.ZodArray<z.ZodObject<{
        kind: z.ZodEnum<{
            PAYMENT: "PAYMENT";
            CREDIT_NOTE: "CREDIT_NOTE";
            INVOICE: "INVOICE";
        }>;
        date: z.ZodString;
        number: z.ZodString;
        reference: z.ZodNullable<z.ZodString>;
        charge: z.ZodString;
        payment: z.ZodString;
        balance: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type CustomerStatementResponse = z.infer<typeof CustomerStatementResponseSchema>;
export declare const ArReconciliationResponseSchema: z.ZodObject<{
    accountsReceivable: z.ZodObject<{
        ledger: z.ZodString;
        subledger: z.ZodString;
        difference: z.ZodString;
        balanced: z.ZodBoolean;
    }, z.core.$strip>;
}, z.core.$strip>;
export type ArReconciliationResponse = z.infer<typeof ArReconciliationResponseSchema>;
//# sourceMappingURL=reports.d.ts.map