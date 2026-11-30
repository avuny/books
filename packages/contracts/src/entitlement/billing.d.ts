import { z } from "@avuny/zod";
/** Buyer-side billing (S6 manual bank transfer): overview, checkout, submit a transfer. */
export declare const BillingErrorCode: {
    readonly PLAN_NOT_FOUND: "PLAN_NOT_FOUND";
    readonly PLAN_NOT_PURCHASABLE: "PLAN_NOT_PURCHASABLE";
    readonly PRICE_NOT_FOUND: "PRICE_NOT_FOUND";
    readonly INVOICE_NOT_FOUND: "INVOICE_NOT_FOUND";
    readonly INVOICE_NOT_OPEN: "INVOICE_NOT_OPEN";
    readonly TRANSFER_ALREADY_SUBMITTED: "TRANSFER_ALREADY_SUBMITTED";
    readonly GATEWAY_UNAVAILABLE: "GATEWAY_UNAVAILABLE";
};
export type BillingErrorCode = (typeof BillingErrorCode)[keyof typeof BillingErrorCode];
/** Where buyers send the money. Stored as the `billing.bank_transfer` platform setting. */
export declare const BankTransferDetailsSchema: z.ZodObject<{
    bankName: z.ZodString;
    accountName: z.ZodString;
    accountNumber: z.ZodString;
    iban: z.ZodOptional<z.ZodString>;
    swift: z.ZodOptional<z.ZodString>;
    instructions: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type BankTransferDetails = z.infer<typeof BankTransferDetailsSchema>;
export declare const BillingInvoiceSchema: z.ZodObject<{
    id: z.ZodString;
    number: z.ZodNullable<z.ZodString>;
    status: z.ZodEnum<{
        void: "void";
        draft: "draft";
        open: "open";
        paid: "paid";
        uncollectible: "uncollectible";
    }>;
    currency: z.ZodString;
    totalMinor: z.ZodNumber;
    amountPaidMinor: z.ZodNumber;
    planName: z.ZodNullable<z.ZodString>;
    issuedAt: z.ZodNullable<z.ZodString>;
    dueAt: z.ZodNullable<z.ZodString>;
    paidAt: z.ZodNullable<z.ZodString>;
    transferStatus: z.ZodNullable<z.ZodEnum<{
        rejected: "rejected";
        pending: "pending";
        succeeded: "succeeded";
    }>>;
    transferRejectReason: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type BillingInvoice = z.infer<typeof BillingInvoiceSchema>;
/** A gateway the buyer can pay through, already filtered to their country and currency. */
export declare const BillingProviderSchema: z.ZodObject<{
    code: z.ZodString;
    name: z.ZodString;
    kind: z.ZodEnum<{
        redirect: "redirect";
        manual_transfer: "manual_transfer";
    }>;
}, z.core.$strip>;
export type BillingProvider = z.infer<typeof BillingProviderSchema>;
export declare const BillingOverviewSchema: z.ZodObject<{
    subscription: z.ZodNullable<z.ZodObject<{
        planName: z.ZodString;
        status: z.ZodString;
        currentPeriodEnd: z.ZodNullable<z.ZodString>;
        trialEndsAt: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>>;
    invoices: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        number: z.ZodNullable<z.ZodString>;
        status: z.ZodEnum<{
            void: "void";
            draft: "draft";
            open: "open";
            paid: "paid";
            uncollectible: "uncollectible";
        }>;
        currency: z.ZodString;
        totalMinor: z.ZodNumber;
        amountPaidMinor: z.ZodNumber;
        planName: z.ZodNullable<z.ZodString>;
        issuedAt: z.ZodNullable<z.ZodString>;
        dueAt: z.ZodNullable<z.ZodString>;
        paidAt: z.ZodNullable<z.ZodString>;
        transferStatus: z.ZodNullable<z.ZodEnum<{
            rejected: "rejected";
            pending: "pending";
            succeeded: "succeeded";
        }>>;
        transferRejectReason: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>>;
    bankTransfer: z.ZodNullable<z.ZodObject<{
        bankName: z.ZodString;
        accountName: z.ZodString;
        accountNumber: z.ZodString;
        iban: z.ZodOptional<z.ZodString>;
        swift: z.ZodOptional<z.ZodString>;
        instructions: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
    providers: z.ZodArray<z.ZodObject<{
        code: z.ZodString;
        name: z.ZodString;
        kind: z.ZodEnum<{
            redirect: "redirect";
            manual_transfer: "manual_transfer";
        }>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type BillingOverview = z.infer<typeof BillingOverviewSchema>;
export declare const BillingOrgParamsSchema: z.ZodObject<{
    orgId: z.ZodString;
}, z.core.$strip>;
export declare const BillingInvoiceParamsSchema: z.ZodObject<{
    orgId: z.ZodString;
    invoiceId: z.ZodString;
}, z.core.$strip>;
export declare const TransferCheckoutBodySchema: z.ZodObject<{
    planId: z.ZodString;
    currency: z.ZodString;
    interval: z.ZodEnum<{
        monthly: "monthly";
        yearly: "yearly";
    }>;
}, z.core.$strip>;
export type TransferCheckoutBody = z.infer<typeof TransferCheckoutBodySchema>;
export declare const TransferCheckoutResultSchema: z.ZodObject<{
    invoice: z.ZodObject<{
        id: z.ZodString;
        number: z.ZodNullable<z.ZodString>;
        status: z.ZodEnum<{
            void: "void";
            draft: "draft";
            open: "open";
            paid: "paid";
            uncollectible: "uncollectible";
        }>;
        currency: z.ZodString;
        totalMinor: z.ZodNumber;
        amountPaidMinor: z.ZodNumber;
        planName: z.ZodNullable<z.ZodString>;
        issuedAt: z.ZodNullable<z.ZodString>;
        dueAt: z.ZodNullable<z.ZodString>;
        paidAt: z.ZodNullable<z.ZodString>;
        transferStatus: z.ZodNullable<z.ZodEnum<{
            rejected: "rejected";
            pending: "pending";
            succeeded: "succeeded";
        }>>;
        transferRejectReason: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>;
    bankTransfer: z.ZodNullable<z.ZodObject<{
        bankName: z.ZodString;
        accountName: z.ZodString;
        accountNumber: z.ZodString;
        iban: z.ZodOptional<z.ZodString>;
        swift: z.ZodOptional<z.ZodString>;
        instructions: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export declare const SubmitTransferBodySchema: z.ZodObject<{
    reference: z.ZodString;
    proofUrl: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type SubmitTransferBody = z.infer<typeof SubmitTransferBodySchema>;
export declare const GatewayCheckoutBodySchema: z.ZodObject<{
    planId: z.ZodString;
    currency: z.ZodString;
    interval: z.ZodEnum<{
        monthly: "monthly";
        yearly: "yearly";
    }>;
    provider: z.ZodString;
}, z.core.$strip>;
export type GatewayCheckoutBody = z.infer<typeof GatewayCheckoutBodySchema>;
export declare const GatewayCheckoutResultSchema: z.ZodObject<{
    invoice: z.ZodObject<{
        id: z.ZodString;
        number: z.ZodNullable<z.ZodString>;
        status: z.ZodEnum<{
            void: "void";
            draft: "draft";
            open: "open";
            paid: "paid";
            uncollectible: "uncollectible";
        }>;
        currency: z.ZodString;
        totalMinor: z.ZodNumber;
        amountPaidMinor: z.ZodNumber;
        planName: z.ZodNullable<z.ZodString>;
        issuedAt: z.ZodNullable<z.ZodString>;
        dueAt: z.ZodNullable<z.ZodString>;
        paidAt: z.ZodNullable<z.ZodString>;
        transferStatus: z.ZodNullable<z.ZodEnum<{
            rejected: "rejected";
            pending: "pending";
            succeeded: "succeeded";
        }>>;
        transferRejectReason: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>;
    redirectUrl: z.ZodString;
}, z.core.$strip>;
/** A plan the buyer can pick, with its active prices from the published version. */
export declare const BillingPlanSchema: z.ZodObject<{
    id: z.ZodString;
    code: z.ZodString;
    name: z.ZodString;
    tier: z.ZodNumber;
    prices: z.ZodArray<z.ZodObject<{
        currency: z.ZodString;
        interval: z.ZodEnum<{
            monthly: "monthly";
            yearly: "yearly";
        }>;
        amountMinor: z.ZodNumber;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type BillingPlan = z.infer<typeof BillingPlanSchema>;
export declare const BillingPlanListSchema: z.ZodObject<{
    plans: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        code: z.ZodString;
        name: z.ZodString;
        tier: z.ZodNumber;
        prices: z.ZodArray<z.ZodObject<{
            currency: z.ZodString;
            interval: z.ZodEnum<{
                monthly: "monthly";
                yearly: "yearly";
            }>;
            amountMinor: z.ZodNumber;
        }, z.core.$strip>>;
    }, z.core.$strip>>;
}, z.core.$strip>;
//# sourceMappingURL=billing.d.ts.map