import { z } from "@avuny/zod";
/** Accounts payable reports. All amounts are integer minor-unit strings; sums use BigInt. */
export declare const AP_AGING_BUCKETS: readonly ["CURRENT", "DAYS_1_30", "DAYS_31_60", "DAYS_61_90", "OVER_90"];
export type ApAgingBucket = (typeof AP_AGING_BUCKETS)[number];
/** Whole days a bill is past due on `asOf` (0 or less means not yet due). */
export declare function daysPastDue(dueDate: string, asOf: string): number;
/** Bucket by days past DUE date: not yet due is CURRENT. */
export declare function agingBucketFor(dueDate: string, asOf: string): ApAgingBucket;
export interface AgingInputBill {
    id: string;
    number: string;
    partyId: string;
    partyName: string | null;
    currency: string;
    dueDate: string;
    outstanding: string;
}
/** Groups open bills by supplier and currency into aging buckets. Bills with nothing outstanding are skipped. */
export declare function buildApAging(bills: readonly AgingInputBill[], asOf: string): ApAgingResponse;
export interface StatementInputRow {
    kind: "BILL" | "PAYMENT" | "CREDIT_NOTE";
    date: string;
    number: string;
    reference: string | null;
    /** Positive minor units. A bill increases what is owed, a payment or a supplier credit note decreases it. */
    amount: string;
}
/** Orders activity by date (bills before payments on the same day) and adds a running balance. */
export declare function buildStatement(rows: readonly StatementInputRow[], openingBalance: string): {
    lines: StatementLine[];
    closingBalance: string;
};
/** Difference between a ledger balance and the subledger it should equal. */
export declare const reconcileAmounts: (ledger: string, subledger: string) => {
    ledger: string;
    subledger: string;
    difference: string;
    balanced: boolean;
};
export declare const ApAgingRowSchema: z.ZodObject<{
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
export declare const ApAgingResponseSchema: z.ZodObject<{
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
export type ApAgingResponse = z.infer<typeof ApAgingResponseSchema>;
export declare const SupplierStatementQuerySchema: z.ZodObject<{
    partyId: z.ZodString;
    from: z.ZodOptional<z.ZodString>;
    to: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const StatementLineSchema: z.ZodObject<{
    kind: z.ZodEnum<{
        BILL: "BILL";
        PAYMENT: "PAYMENT";
        CREDIT_NOTE: "CREDIT_NOTE";
    }>;
    date: z.ZodString;
    number: z.ZodString;
    reference: z.ZodNullable<z.ZodString>;
    charge: z.ZodString;
    payment: z.ZodString;
    credit: z.ZodString;
    balance: z.ZodString;
}, z.core.$strip>;
export type StatementLine = z.infer<typeof StatementLineSchema>;
export declare const SupplierStatementResponseSchema: z.ZodObject<{
    partyId: z.ZodString;
    partyName: z.ZodNullable<z.ZodString>;
    currency: z.ZodNullable<z.ZodString>;
    from: z.ZodNullable<z.ZodString>;
    to: z.ZodNullable<z.ZodString>;
    openingBalance: z.ZodString;
    closingBalance: z.ZodString;
    lines: z.ZodArray<z.ZodObject<{
        kind: z.ZodEnum<{
            BILL: "BILL";
            PAYMENT: "PAYMENT";
            CREDIT_NOTE: "CREDIT_NOTE";
        }>;
        date: z.ZodString;
        number: z.ZodString;
        reference: z.ZodNullable<z.ZodString>;
        charge: z.ZodString;
        payment: z.ZodString;
        credit: z.ZodString;
        balance: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type SupplierStatementResponse = z.infer<typeof SupplierStatementResponseSchema>;
export declare const ApReconciliationResponseSchema: z.ZodObject<{
    accountsPayable: z.ZodObject<{
        ledger: z.ZodString;
        subledger: z.ZodString;
        difference: z.ZodString;
        balanced: z.ZodBoolean;
    }, z.core.$strip>;
    goodsReceivedNotInvoiced: z.ZodObject<{
        ledger: z.ZodString;
        subledger: z.ZodString;
        difference: z.ZodString;
        balanced: z.ZodBoolean;
    }, z.core.$strip>;
}, z.core.$strip>;
export type ApReconciliationResponse = z.infer<typeof ApReconciliationResponseSchema>;
//# sourceMappingURL=reports.d.ts.map