import { z } from "@avuny/zod";
export declare const VendorPaymentStatusSchema: z.ZodEnum<{
    DRAFT: "DRAFT";
    POSTED: "POSTED";
    REVERSED: "REVERSED";
}>;
export declare const VendorPaymentMethodSchema: z.ZodEnum<{
    cash: "cash";
    bank: "bank";
}>;
/** The payment amount is the sum of its allocations: every unit paid is applied to a posted bill. */
export declare const VendorPaymentAllocationInputSchema: z.ZodObject<{
    vendorBillId: z.ZodString;
    amountMinor: z.ZodString;
}, z.core.$strip>;
export type VendorPaymentAllocationInput = z.infer<typeof VendorPaymentAllocationInputSchema>;
export declare const VendorPaymentAllocationDtoSchema: z.ZodObject<{
    id: z.ZodString;
    vendorBillId: z.ZodString;
    vendorBillNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    supplierInvoiceNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    amount: z.ZodString;
}, z.core.$strip>;
export type VendorPaymentAllocationDto = z.infer<typeof VendorPaymentAllocationDtoSchema>;
export declare const CreateVendorPaymentSchema: z.ZodObject<{
    allocations: z.ZodArray<z.ZodObject<{
        vendorBillId: z.ZodString;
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
export type CreateVendorPaymentInput = z.infer<typeof CreateVendorPaymentSchema>;
export declare const UpdateVendorPaymentSchema: z.ZodObject<{
    paymentDate: z.ZodOptional<z.ZodString>;
    method: z.ZodOptional<z.ZodEnum<{
        cash: "cash";
        bank: "bank";
    }>>;
    referenceNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    allocations: z.ZodOptional<z.ZodArray<z.ZodObject<{
        vendorBillId: z.ZodString;
        amountMinor: z.ZodString;
    }, z.core.$strip>>>;
}, z.core.$strip>;
export type UpdateVendorPaymentInput = z.infer<typeof UpdateVendorPaymentSchema>;
export declare const ReverseVendorPaymentSchema: z.ZodObject<{
    reason: z.ZodString;
}, z.core.$strip>;
export type ReverseVendorPaymentInput = z.infer<typeof ReverseVendorPaymentSchema>;
export declare const VendorPaymentDtoSchema: z.ZodObject<{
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
        vendorBillId: z.ZodString;
        vendorBillNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        supplierInvoiceNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        amount: z.ZodString;
    }, z.core.$strip>>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type VendorPaymentDto = z.infer<typeof VendorPaymentDtoSchema>;
export declare const VendorPaymentListResponseSchema: z.ZodObject<{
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
            vendorBillId: z.ZodString;
            vendorBillNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            supplierInvoiceNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            amount: z.ZodString;
        }, z.core.$strip>>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type VendorPaymentListResponse = z.infer<typeof VendorPaymentListResponseSchema>;
//# sourceMappingURL=schemas.d.ts.map