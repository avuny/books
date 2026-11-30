import { z } from "@avuny/zod";
export declare const VendorBillStatusSchema: z.ZodEnum<{
    DRAFT: "DRAFT";
    POSTED: "POSTED";
    REVERSED: "REVERSED";
}>;
/**
 * One bill line invoices part or all of one posted receipt line, in that line's unit.
 * `netAmountMinor` is the line amount as printed on the supplier invoice (before tax).
 */
export declare const VendorBillLineInputSchema: z.ZodObject<{
    purchaseReceiptLineId: z.ZodString;
    billedQty: z.ZodString;
    netAmountMinor: z.ZodString;
    taxRateBps: z.ZodDefault<z.ZodNumber>;
    description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export type VendorBillLineInput = z.infer<typeof VendorBillLineInputSchema>;
export declare const VendorBillLineDtoSchema: z.ZodObject<{
    id: z.ZodString;
    lineNo: z.ZodNumber;
    purchaseReceiptLineId: z.ZodString;
    purchaseReceiptId: z.ZodString;
    purchaseReceiptNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    itemId: z.ZodString;
    itemName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    unitId: z.ZodString;
    unitSymbol: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    description: z.ZodNullable<z.ZodString>;
    billedQty: z.ZodString;
    billedBaseQty: z.ZodString;
    netAmount: z.ZodString;
    taxRateBps: z.ZodNumber;
    taxAmount: z.ZodString;
    lineTotal: z.ZodString;
    matchedValue: z.ZodString;
}, z.core.$strip>;
export type VendorBillLineDto = z.infer<typeof VendorBillLineDtoSchema>;
export declare const CreateVendorBillSchema: z.ZodObject<{
    lines: z.ZodArray<z.ZodObject<{
        purchaseReceiptLineId: z.ZodString;
        billedQty: z.ZodString;
        netAmountMinor: z.ZodString;
        taxRateBps: z.ZodDefault<z.ZodNumber>;
        description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    }, z.core.$strip>>;
    supplierInvoiceNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    invoiceDate: z.ZodString;
    dueDate: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    paymentTermId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    partyId: z.ZodString;
}, z.core.$strip>;
export type CreateVendorBillInput = z.infer<typeof CreateVendorBillSchema>;
/** Prefills the bill with the unbilled accepted quantity of one posted receipt, at the receipt value. */
export declare const CreateVendorBillFromReceiptSchema: z.ZodObject<{
    supplierInvoiceNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    invoiceDate: z.ZodString;
    dueDate: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    paymentTermId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    purchaseReceiptId: z.ZodString;
}, z.core.$strip>;
export type CreateVendorBillFromReceiptInput = z.infer<typeof CreateVendorBillFromReceiptSchema>;
export declare const UpdateVendorBillSchema: z.ZodObject<{
    supplierInvoiceNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    invoiceDate: z.ZodOptional<z.ZodString>;
    dueDate: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    paymentTermId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    lines: z.ZodOptional<z.ZodArray<z.ZodObject<{
        purchaseReceiptLineId: z.ZodString;
        billedQty: z.ZodString;
        netAmountMinor: z.ZodString;
        taxRateBps: z.ZodDefault<z.ZodNumber>;
        description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    }, z.core.$strip>>>;
}, z.core.$strip>;
export type UpdateVendorBillInput = z.infer<typeof UpdateVendorBillSchema>;
export declare const ReverseVendorBillSchema: z.ZodObject<{
    reason: z.ZodString;
}, z.core.$strip>;
export type ReverseVendorBillInput = z.infer<typeof ReverseVendorBillSchema>;
export declare const VendorBillDtoSchema: z.ZodObject<{
    id: z.ZodString;
    number: z.ZodString;
    partyId: z.ZodString;
    partyName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    supplierInvoiceNumber: z.ZodNullable<z.ZodString>;
    invoiceDate: z.ZodString;
    dueDate: z.ZodString;
    paymentTermId: z.ZodNullable<z.ZodString>;
    paymentTermName: z.ZodNullable<z.ZodString>;
    notes: z.ZodNullable<z.ZodString>;
    status: z.ZodEnum<{
        DRAFT: "DRAFT";
        POSTED: "POSTED";
        REVERSED: "REVERSED";
    }>;
    currency: z.ZodString;
    subtotal: z.ZodString;
    taxAmount: z.ZodString;
    total: z.ZodString;
    receivedValue: z.ZodString;
    priceVariance: z.ZodString;
    paidAmount: z.ZodString;
    creditedAmount: z.ZodString;
    outstandingAmount: z.ZodString;
    paymentStatus: z.ZodNullable<z.ZodEnum<{
        UNPAID: "UNPAID";
        PARTIALLY_PAID: "PARTIALLY_PAID";
        PAID: "PAID";
    }>>;
    journalEntryId: z.ZodNullable<z.ZodString>;
    postedAt: z.ZodNullable<z.ZodString>;
    postedBy: z.ZodNullable<z.ZodString>;
    reversedAt: z.ZodNullable<z.ZodString>;
    reversedBy: z.ZodNullable<z.ZodString>;
    reverseReason: z.ZodNullable<z.ZodString>;
    createdBy: z.ZodNullable<z.ZodString>;
    lines: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        lineNo: z.ZodNumber;
        purchaseReceiptLineId: z.ZodString;
        purchaseReceiptId: z.ZodString;
        purchaseReceiptNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        itemId: z.ZodString;
        itemName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        unitId: z.ZodString;
        unitSymbol: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        description: z.ZodNullable<z.ZodString>;
        billedQty: z.ZodString;
        billedBaseQty: z.ZodString;
        netAmount: z.ZodString;
        taxRateBps: z.ZodNumber;
        taxAmount: z.ZodString;
        lineTotal: z.ZodString;
        matchedValue: z.ZodString;
    }, z.core.$strip>>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type VendorBillDto = z.infer<typeof VendorBillDtoSchema>;
export declare const VendorBillListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        number: z.ZodString;
        partyId: z.ZodString;
        partyName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        supplierInvoiceNumber: z.ZodNullable<z.ZodString>;
        invoiceDate: z.ZodString;
        dueDate: z.ZodString;
        paymentTermId: z.ZodNullable<z.ZodString>;
        paymentTermName: z.ZodNullable<z.ZodString>;
        notes: z.ZodNullable<z.ZodString>;
        status: z.ZodEnum<{
            DRAFT: "DRAFT";
            POSTED: "POSTED";
            REVERSED: "REVERSED";
        }>;
        currency: z.ZodString;
        subtotal: z.ZodString;
        taxAmount: z.ZodString;
        total: z.ZodString;
        receivedValue: z.ZodString;
        priceVariance: z.ZodString;
        paidAmount: z.ZodString;
        creditedAmount: z.ZodString;
        outstandingAmount: z.ZodString;
        paymentStatus: z.ZodNullable<z.ZodEnum<{
            UNPAID: "UNPAID";
            PARTIALLY_PAID: "PARTIALLY_PAID";
            PAID: "PAID";
        }>>;
        journalEntryId: z.ZodNullable<z.ZodString>;
        postedAt: z.ZodNullable<z.ZodString>;
        postedBy: z.ZodNullable<z.ZodString>;
        reversedAt: z.ZodNullable<z.ZodString>;
        reversedBy: z.ZodNullable<z.ZodString>;
        reverseReason: z.ZodNullable<z.ZodString>;
        createdBy: z.ZodNullable<z.ZodString>;
        lines: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            lineNo: z.ZodNumber;
            purchaseReceiptLineId: z.ZodString;
            purchaseReceiptId: z.ZodString;
            purchaseReceiptNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            itemId: z.ZodString;
            itemName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            unitId: z.ZodString;
            unitSymbol: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            description: z.ZodNullable<z.ZodString>;
            billedQty: z.ZodString;
            billedBaseQty: z.ZodString;
            netAmount: z.ZodString;
            taxRateBps: z.ZodNumber;
            taxAmount: z.ZodString;
            lineTotal: z.ZodString;
            matchedValue: z.ZodString;
        }, z.core.$strip>>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type VendorBillListResponse = z.infer<typeof VendorBillListResponseSchema>;
//# sourceMappingURL=schemas.d.ts.map