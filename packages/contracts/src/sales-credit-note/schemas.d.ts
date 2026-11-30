import { z } from "@avuny/zod";
export declare const SalesCreditNoteStatusSchema: z.ZodEnum<{
    DRAFT: "DRAFT";
    POSTED: "POSTED";
    REVERSED: "REVERSED";
}>;
export declare const CreateSalesCreditNoteSchema: z.ZodObject<{
    creditDate: z.ZodString;
    amountMinor: z.ZodString;
    reason: z.ZodString;
    notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    salesInvoiceId: z.ZodString;
}, z.core.$strip>;
export type CreateSalesCreditNoteInput = z.infer<typeof CreateSalesCreditNoteSchema>;
export declare const UpdateSalesCreditNoteSchema: z.ZodObject<{
    creditDate: z.ZodOptional<z.ZodString>;
    amountMinor: z.ZodOptional<z.ZodString>;
    reason: z.ZodOptional<z.ZodString>;
    notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export type UpdateSalesCreditNoteInput = z.infer<typeof UpdateSalesCreditNoteSchema>;
export declare const ReverseSalesCreditNoteSchema: z.ZodObject<{
    reason: z.ZodString;
}, z.core.$strip>;
export type ReverseSalesCreditNoteInput = z.infer<typeof ReverseSalesCreditNoteSchema>;
export declare const SalesCreditNoteDtoSchema: z.ZodObject<{
    id: z.ZodString;
    number: z.ZodString;
    partyId: z.ZodString;
    customerName: z.ZodNullable<z.ZodString>;
    salesInvoiceId: z.ZodString;
    salesInvoiceNumber: z.ZodNullable<z.ZodString>;
    creditDate: z.ZodString;
    reason: z.ZodString;
    notes: z.ZodNullable<z.ZodString>;
    status: z.ZodEnum<{
        DRAFT: "DRAFT";
        POSTED: "POSTED";
        REVERSED: "REVERSED";
    }>;
    currency: z.ZodString;
    netAmount: z.ZodString;
    taxAmount: z.ZodString;
    total: z.ZodString;
    journalEntryId: z.ZodNullable<z.ZodString>;
    postedAt: z.ZodNullable<z.ZodString>;
    postedBy: z.ZodNullable<z.ZodString>;
    reversedAt: z.ZodNullable<z.ZodString>;
    reversedBy: z.ZodNullable<z.ZodString>;
    reverseReason: z.ZodNullable<z.ZodString>;
    createdBy: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type SalesCreditNoteDto = z.infer<typeof SalesCreditNoteDtoSchema>;
export declare const SalesCreditNoteListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        number: z.ZodString;
        partyId: z.ZodString;
        customerName: z.ZodNullable<z.ZodString>;
        salesInvoiceId: z.ZodString;
        salesInvoiceNumber: z.ZodNullable<z.ZodString>;
        creditDate: z.ZodString;
        reason: z.ZodString;
        notes: z.ZodNullable<z.ZodString>;
        status: z.ZodEnum<{
            DRAFT: "DRAFT";
            POSTED: "POSTED";
            REVERSED: "REVERSED";
        }>;
        currency: z.ZodString;
        netAmount: z.ZodString;
        taxAmount: z.ZodString;
        total: z.ZodString;
        journalEntryId: z.ZodNullable<z.ZodString>;
        postedAt: z.ZodNullable<z.ZodString>;
        postedBy: z.ZodNullable<z.ZodString>;
        reversedAt: z.ZodNullable<z.ZodString>;
        reversedBy: z.ZodNullable<z.ZodString>;
        reverseReason: z.ZodNullable<z.ZodString>;
        createdBy: z.ZodNullable<z.ZodString>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type SalesCreditNoteListResponse = z.infer<typeof SalesCreditNoteListResponseSchema>;
//# sourceMappingURL=schemas.d.ts.map