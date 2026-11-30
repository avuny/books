import { z } from "@avuny/zod";
export declare const CustomerPaymentStatusSchema: z.ZodEnum<{
    DRAFT: "DRAFT";
    POSTED: "POSTED";
    REVERSED: "REVERSED";
}>;
export declare const CustomerPaymentMethodSchema: z.ZodEnum<{
    cash: "cash";
    bank: "bank";
}>;
/** The payment amount is the sum of its allocations: every unit paid is applied to a posted invoice. */
export declare const CustomerPaymentAllocationInputSchema: z.ZodObject<{
    salesInvoiceId: z.ZodString;
    amountMinor: z.ZodString;
}, z.core.$strip>;
export type CustomerPaymentAllocationInput = z.infer<typeof CustomerPaymentAllocationInputSchema>;
export declare const CustomerPaymentAllocationDtoSchema: z.ZodObject<{
    id: z.ZodString;
    salesInvoiceId: z.ZodString;
    salesInvoiceNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    amount: z.ZodString;
}, z.core.$strip>;
export type CustomerPaymentAllocationDto = z.infer<typeof CustomerPaymentAllocationDtoSchema>;
export declare const CreateCustomerPaymentSchema: z.ZodObject<{
    allocations: z.ZodArray<z.ZodObject<{
        salesInvoiceId: z.ZodString;
        amountMinor: z.ZodString;
    }, z.core.$strip>>;
    paymentDate: z.ZodString;
    method: z.ZodEnum<{
        cash: "cash";
        bank: "bank";
    }>;
    referenceNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    partyId: z.ZodString;
}, z.core.$strip>;
export type CreateCustomerPaymentInput = z.infer<typeof CreateCustomerPaymentSchema>;
export declare const UpdateCustomerPaymentSchema: z.ZodObject<{
    paymentDate: z.ZodOptional<z.ZodString>;
    method: z.ZodOptional<z.ZodEnum<{
        cash: "cash";
        bank: "bank";
    }>>;
    referenceNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    allocations: z.ZodOptional<z.ZodArray<z.ZodObject<{
        salesInvoiceId: z.ZodString;
        amountMinor: z.ZodString;
    }, z.core.$strip>>>;
}, z.core.$strip>;
export type UpdateCustomerPaymentInput = z.infer<typeof UpdateCustomerPaymentSchema>;
export declare const ReverseCustomerPaymentSchema: z.ZodObject<{
    reason: z.ZodString;
}, z.core.$strip>;
export type ReverseCustomerPaymentInput = z.infer<typeof ReverseCustomerPaymentSchema>;
export declare const CustomerPaymentDtoSchema: z.ZodObject<{
    id: z.ZodString;
    number: z.ZodString;
    partyId: z.ZodString;
    partyName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    paymentDate: z.ZodString;
    method: z.ZodEnum<{
        cash: "cash";
        bank: "bank";
    }>;
    referenceNumber: z.ZodNullable<z.ZodString>;
    notes: z.ZodNullable<z.ZodString>;
    status: z.ZodEnum<{
        DRAFT: "DRAFT";
        POSTED: "POSTED";
        REVERSED: "REVERSED";
    }>;
    currency: z.ZodString;
    amount: z.ZodString;
    journalEntryId: z.ZodNullable<z.ZodString>;
    postedAt: z.ZodNullable<z.ZodString>;
    postedBy: z.ZodNullable<z.ZodString>;
    reversedAt: z.ZodNullable<z.ZodString>;
    reversedBy: z.ZodNullable<z.ZodString>;
    reverseReason: z.ZodNullable<z.ZodString>;
    createdBy: z.ZodNullable<z.ZodString>;
    allocations: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        salesInvoiceId: z.ZodString;
        salesInvoiceNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        amount: z.ZodString;
    }, z.core.$strip>>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type CustomerPaymentDto = z.infer<typeof CustomerPaymentDtoSchema>;
export declare const CustomerPaymentListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        number: z.ZodString;
        partyId: z.ZodString;
        partyName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        paymentDate: z.ZodString;
        method: z.ZodEnum<{
            cash: "cash";
            bank: "bank";
        }>;
        referenceNumber: z.ZodNullable<z.ZodString>;
        notes: z.ZodNullable<z.ZodString>;
        status: z.ZodEnum<{
            DRAFT: "DRAFT";
            POSTED: "POSTED";
            REVERSED: "REVERSED";
        }>;
        currency: z.ZodString;
        amount: z.ZodString;
        journalEntryId: z.ZodNullable<z.ZodString>;
        postedAt: z.ZodNullable<z.ZodString>;
        postedBy: z.ZodNullable<z.ZodString>;
        reversedAt: z.ZodNullable<z.ZodString>;
        reversedBy: z.ZodNullable<z.ZodString>;
        reverseReason: z.ZodNullable<z.ZodString>;
        createdBy: z.ZodNullable<z.ZodString>;
        allocations: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            salesInvoiceId: z.ZodString;
            salesInvoiceNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            amount: z.ZodString;
        }, z.core.$strip>>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type CustomerPaymentListResponse = z.infer<typeof CustomerPaymentListResponseSchema>;
//# sourceMappingURL=schemas.d.ts.map