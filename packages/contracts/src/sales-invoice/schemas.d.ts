import { z } from "@avuny/zod";
export declare const SalesInvoiceStatusSchema: z.ZodEnum<{
    DRAFT: "DRAFT";
    POSTED: "POSTED";
    REVERSED: "REVERSED";
}>;
export declare const SalesInvoicePaymentStatusSchema: z.ZodEnum<{
    UNPAID: "UNPAID";
    PARTIALLY_PAID: "PARTIALLY_PAID";
    PAID: "PAID";
}>;
/**
 * One invoice line bills part or all of one posted delivery line, in that line's unit. Prices, discount and tax
 * come from the sales order line the goods were ordered on, so a customer is charged what was agreed.
 */
export declare const SalesInvoiceLineInputSchema: z.ZodObject<{
    salesDeliveryLineId: z.ZodString;
    quantity: z.ZodString;
    description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export type SalesInvoiceLineInput = z.infer<typeof SalesInvoiceLineInputSchema>;
export declare const SalesInvoiceLineDtoSchema: z.ZodObject<{
    id: z.ZodString;
    lineNo: z.ZodNumber;
    salesOrderLineId: z.ZodString;
    salesDeliveryLineId: z.ZodString;
    salesDeliveryId: z.ZodString;
    salesDeliveryNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    itemId: z.ZodString;
    itemName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    unitId: z.ZodString;
    unitSymbol: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    description: z.ZodNullable<z.ZodString>;
    quantity: z.ZodString;
    baseQuantity: z.ZodString;
    unitPrice: z.ZodString;
    discountAmount: z.ZodString;
    netAmount: z.ZodString;
    taxRateBps: z.ZodNumber;
    taxAmount: z.ZodString;
    lineTotal: z.ZodString;
}, z.core.$strip>;
export type SalesInvoiceLineDto = z.infer<typeof SalesInvoiceLineDtoSchema>;
/** The sales order comes from the path or the body; the customer is the order's customer. */
export declare const CreateSalesInvoiceSchema: z.ZodObject<{
    lines: z.ZodArray<z.ZodObject<{
        salesDeliveryLineId: z.ZodString;
        quantity: z.ZodString;
        description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    }, z.core.$strip>>;
    invoiceDate: z.ZodString;
    dueDate: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    paymentTermId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    salesOrderId: z.ZodString;
}, z.core.$strip>;
export type CreateSalesInvoiceInput = z.infer<typeof CreateSalesInvoiceSchema>;
/** Prefills the invoice with the uninvoiced quantity of one posted delivery. */
export declare const CreateSalesInvoiceFromDeliverySchema: z.ZodObject<{
    invoiceDate: z.ZodString;
    dueDate: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    paymentTermId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export type CreateSalesInvoiceFromDeliveryInput = z.infer<typeof CreateSalesInvoiceFromDeliverySchema>;
export declare const UpdateSalesInvoiceSchema: z.ZodObject<{
    invoiceDate: z.ZodOptional<z.ZodString>;
    dueDate: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    paymentTermId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    lines: z.ZodOptional<z.ZodArray<z.ZodObject<{
        salesDeliveryLineId: z.ZodString;
        quantity: z.ZodString;
        description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    }, z.core.$strip>>>;
}, z.core.$strip>;
export type UpdateSalesInvoiceInput = z.infer<typeof UpdateSalesInvoiceSchema>;
/**
 * Sales receipt (POS style): invoices what is left on one posted delivery, posts the invoice and
 * records a posted, fully allocated customer payment in one step.
 */
export declare const CreateSalesReceiptSchema: z.ZodObject<{
    invoiceDate: z.ZodString;
    notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    method: z.ZodEnum<{
        cash: "cash";
        bank: "bank";
    }>;
    referenceNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export type CreateSalesReceiptInput = z.infer<typeof CreateSalesReceiptSchema>;
export declare const ReverseSalesInvoiceSchema: z.ZodObject<{
    reason: z.ZodString;
}, z.core.$strip>;
export type ReverseSalesInvoiceInput = z.infer<typeof ReverseSalesInvoiceSchema>;
export declare const SalesInvoiceDtoSchema: z.ZodObject<{
    id: z.ZodString;
    number: z.ZodString;
    salesOrderId: z.ZodString;
    salesOrderNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    partyId: z.ZodString;
    customerName: z.ZodNullable<z.ZodString>;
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
    discountAmount: z.ZodString;
    taxAmount: z.ZodString;
    total: z.ZodString;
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
        salesOrderLineId: z.ZodString;
        salesDeliveryLineId: z.ZodString;
        salesDeliveryId: z.ZodString;
        salesDeliveryNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        itemId: z.ZodString;
        itemName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        unitId: z.ZodString;
        unitSymbol: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        description: z.ZodNullable<z.ZodString>;
        quantity: z.ZodString;
        baseQuantity: z.ZodString;
        unitPrice: z.ZodString;
        discountAmount: z.ZodString;
        netAmount: z.ZodString;
        taxRateBps: z.ZodNumber;
        taxAmount: z.ZodString;
        lineTotal: z.ZodString;
    }, z.core.$strip>>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type SalesInvoiceDto = z.infer<typeof SalesInvoiceDtoSchema>;
export declare const SalesInvoiceListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        number: z.ZodString;
        salesOrderId: z.ZodString;
        salesOrderNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        partyId: z.ZodString;
        customerName: z.ZodNullable<z.ZodString>;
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
        discountAmount: z.ZodString;
        taxAmount: z.ZodString;
        total: z.ZodString;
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
            salesOrderLineId: z.ZodString;
            salesDeliveryLineId: z.ZodString;
            salesDeliveryId: z.ZodString;
            salesDeliveryNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            itemId: z.ZodString;
            itemName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            unitId: z.ZodString;
            unitSymbol: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            description: z.ZodNullable<z.ZodString>;
            quantity: z.ZodString;
            baseQuantity: z.ZodString;
            unitPrice: z.ZodString;
            discountAmount: z.ZodString;
            netAmount: z.ZodString;
            taxRateBps: z.ZodNumber;
            taxAmount: z.ZodString;
            lineTotal: z.ZodString;
        }, z.core.$strip>>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type SalesInvoiceListResponse = z.infer<typeof SalesInvoiceListResponseSchema>;
export declare const SalesReceiptDtoSchema: z.ZodObject<{
    invoice: z.ZodObject<{
        id: z.ZodString;
        number: z.ZodString;
        salesOrderId: z.ZodString;
        salesOrderNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        partyId: z.ZodString;
        customerName: z.ZodNullable<z.ZodString>;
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
        discountAmount: z.ZodString;
        taxAmount: z.ZodString;
        total: z.ZodString;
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
            salesOrderLineId: z.ZodString;
            salesDeliveryLineId: z.ZodString;
            salesDeliveryId: z.ZodString;
            salesDeliveryNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            itemId: z.ZodString;
            itemName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            unitId: z.ZodString;
            unitSymbol: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            description: z.ZodNullable<z.ZodString>;
            quantity: z.ZodString;
            baseQuantity: z.ZodString;
            unitPrice: z.ZodString;
            discountAmount: z.ZodString;
            netAmount: z.ZodString;
            taxRateBps: z.ZodNumber;
            taxAmount: z.ZodString;
            lineTotal: z.ZodString;
        }, z.core.$strip>>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>;
    payment: z.ZodObject<{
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
}, z.core.$strip>;
export type SalesReceiptDto = z.infer<typeof SalesReceiptDtoSchema>;
//# sourceMappingURL=schemas.d.ts.map