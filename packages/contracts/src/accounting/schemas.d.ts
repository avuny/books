import { z } from "@avuny/zod";
export declare const AccountTypeSchema: z.ZodEnum<{
    ASSET: "ASSET";
    LIABILITY: "LIABILITY";
    EQUITY: "EQUITY";
    REVENUE: "REVENUE";
    EXPENSE: "EXPENSE";
}>;
export declare const AccountNormalBalanceSchema: z.ZodEnum<{
    DEBIT: "DEBIT";
    CREDIT: "CREDIT";
}>;
export declare const AccountMappingKeySchema: z.ZodEnum<{
    CASH: "CASH";
    BANK: "BANK";
    ACCOUNTS_RECEIVABLE: "ACCOUNTS_RECEIVABLE";
    ACCOUNTS_PAYABLE: "ACCOUNTS_PAYABLE";
    INVENTORY_ASSET: "INVENTORY_ASSET";
    INVENTORY_IN_TRANSIT: "INVENTORY_IN_TRANSIT";
    INPUT_TAX: "INPUT_TAX";
    OUTPUT_TAX: "OUTPUT_TAX";
    SALES_REVENUE: "SALES_REVENUE";
    OTHER_REVENUE: "OTHER_REVENUE";
    SALES_RETURNS: "SALES_RETURNS";
    SALES_DISCOUNTS: "SALES_DISCOUNTS";
    COST_OF_GOODS_SOLD: "COST_OF_GOODS_SOLD";
    INVENTORY_WRITE_OFF: "INVENTORY_WRITE_OFF";
    INVENTORY_SHRINKAGE: "INVENTORY_SHRINKAGE";
    OPENING_BALANCE_EQUITY: "OPENING_BALANCE_EQUITY";
    GOODS_RECEIVED_NOT_INVOICED: "GOODS_RECEIVED_NOT_INVOICED";
    CUSTOMER_ADVANCES: "CUSTOMER_ADVANCES";
    SUPPLIER_ADVANCES: "SUPPLIER_ADVANCES";
    OWNERS_CAPITAL: "OWNERS_CAPITAL";
    OWNERS_DRAWINGS: "OWNERS_DRAWINGS";
    RETAINED_EARNINGS: "RETAINED_EARNINGS";
    FIXED_ASSETS: "FIXED_ASSETS";
    ACCUMULATED_DEPRECIATION: "ACCUMULATED_DEPRECIATION";
    DEPRECIATION_EXPENSE: "DEPRECIATION_EXPENSE";
    SALARIES: "SALARIES";
    RENT: "RENT";
    UTILITIES: "UTILITIES";
    DELIVERY_EXPENSE: "DELIVERY_EXPENSE";
    MARKETING: "MARKETING";
    MAINTENANCE: "MAINTENANCE";
    BANK_FEES: "BANK_FEES";
    GENERAL_EXPENSES: "GENERAL_EXPENSES";
    PREPAID_EXPENSES: "PREPAID_EXPENSES";
    LONG_TERM_LOANS: "LONG_TERM_LOANS";
    INVENTORY_VALUATION_ADJUSTMENT: "INVENTORY_VALUATION_ADJUSTMENT";
    PURCHASE_PRICE_VARIANCE: "PURCHASE_PRICE_VARIANCE";
}>;
export declare const JournalEntryStatusSchema: z.ZodEnum<{
    DRAFT: "DRAFT";
    POSTED: "POSTED";
    REVERSED: "REVERSED";
}>;
export declare const AccountingPeriodStatusSchema: z.ZodEnum<{
    OPEN: "OPEN";
    CLOSED: "CLOSED";
}>;
export declare const CreateAccountSchema: z.ZodObject<{
    code: z.ZodString;
    name: z.ZodString;
    description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    type: z.ZodEnum<{
        ASSET: "ASSET";
        LIABILITY: "LIABILITY";
        EQUITY: "EQUITY";
        REVENUE: "REVENUE";
        EXPENSE: "EXPENSE";
    }>;
    normalBalance: z.ZodOptional<z.ZodEnum<{
        DEBIT: "DEBIT";
        CREDIT: "CREDIT";
    }>>;
    parentId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    allowPosting: z.ZodDefault<z.ZodBoolean>;
}, z.core.$strip>;
export type CreateAccountInput = z.infer<typeof CreateAccountSchema>;
export declare const UpdateAccountSchema: z.ZodObject<{
    code: z.ZodOptional<z.ZodString>;
    name: z.ZodOptional<z.ZodString>;
    description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    parentId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    allowPosting: z.ZodOptional<z.ZodBoolean>;
    isActive: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strip>;
export type UpdateAccountInput = z.infer<typeof UpdateAccountSchema>;
export declare const AccountDtoSchema: z.ZodObject<{
    id: z.ZodString;
    orgId: z.ZodString;
    code: z.ZodString;
    name: z.ZodString;
    description: z.ZodNullable<z.ZodString>;
    type: z.ZodEnum<{
        ASSET: "ASSET";
        LIABILITY: "LIABILITY";
        EQUITY: "EQUITY";
        REVENUE: "REVENUE";
        EXPENSE: "EXPENSE";
    }>;
    normalBalance: z.ZodEnum<{
        DEBIT: "DEBIT";
        CREDIT: "CREDIT";
    }>;
    parentId: z.ZodNullable<z.ZodString>;
    systemKey: z.ZodNullable<z.ZodString>;
    isSystem: z.ZodBoolean;
    isActive: z.ZodBoolean;
    allowPosting: z.ZodBoolean;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type AccountDto = z.infer<typeof AccountDtoSchema>;
export declare const AccountOffsetListQuerySchema: z.ZodObject<{
    page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    pageSize: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    search: z.ZodOptional<z.ZodString>;
    type: z.ZodOptional<z.ZodEnum<{
        ASSET: "ASSET";
        LIABILITY: "LIABILITY";
        EQUITY: "EQUITY";
        REVENUE: "REVENUE";
        EXPENSE: "EXPENSE";
    }>>;
    isActive: z.ZodOptional<z.ZodPipe<z.ZodEnum<{
        true: "true";
        false: "false";
    }>, z.ZodTransform<boolean, "true" | "false">>>;
    postableOnly: z.ZodOptional<z.ZodPipe<z.ZodEnum<{
        true: "true";
        false: "false";
    }>, z.ZodTransform<boolean, "true" | "false">>>;
}, z.core.$strip>;
export type AccountOffsetListQuery = z.infer<typeof AccountOffsetListQuerySchema>;
export declare const AccountOffsetListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        orgId: z.ZodString;
        code: z.ZodString;
        name: z.ZodString;
        description: z.ZodNullable<z.ZodString>;
        type: z.ZodEnum<{
            ASSET: "ASSET";
            LIABILITY: "LIABILITY";
            EQUITY: "EQUITY";
            REVENUE: "REVENUE";
            EXPENSE: "EXPENSE";
        }>;
        normalBalance: z.ZodEnum<{
            DEBIT: "DEBIT";
            CREDIT: "CREDIT";
        }>;
        parentId: z.ZodNullable<z.ZodString>;
        systemKey: z.ZodNullable<z.ZodString>;
        isSystem: z.ZodBoolean;
        isActive: z.ZodBoolean;
        allowPosting: z.ZodBoolean;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>>;
    page: z.ZodNumber;
    pageSize: z.ZodNumber;
    total: z.ZodNumber;
}, z.core.$strip>;
export type AccountOffsetListResponse = z.infer<typeof AccountOffsetListResponseSchema>;
export declare const DeleteAccountResponseSchema: z.ZodObject<{
    id: z.ZodString;
}, z.core.$strip>;
export type DeleteAccountResponse = z.infer<typeof DeleteAccountResponseSchema>;
export declare const AccountMappingDtoSchema: z.ZodObject<{
    key: z.ZodEnum<{
        CASH: "CASH";
        BANK: "BANK";
        ACCOUNTS_RECEIVABLE: "ACCOUNTS_RECEIVABLE";
        ACCOUNTS_PAYABLE: "ACCOUNTS_PAYABLE";
        INVENTORY_ASSET: "INVENTORY_ASSET";
        INVENTORY_IN_TRANSIT: "INVENTORY_IN_TRANSIT";
        INPUT_TAX: "INPUT_TAX";
        OUTPUT_TAX: "OUTPUT_TAX";
        SALES_REVENUE: "SALES_REVENUE";
        OTHER_REVENUE: "OTHER_REVENUE";
        SALES_RETURNS: "SALES_RETURNS";
        SALES_DISCOUNTS: "SALES_DISCOUNTS";
        COST_OF_GOODS_SOLD: "COST_OF_GOODS_SOLD";
        INVENTORY_WRITE_OFF: "INVENTORY_WRITE_OFF";
        INVENTORY_SHRINKAGE: "INVENTORY_SHRINKAGE";
        OPENING_BALANCE_EQUITY: "OPENING_BALANCE_EQUITY";
        GOODS_RECEIVED_NOT_INVOICED: "GOODS_RECEIVED_NOT_INVOICED";
        CUSTOMER_ADVANCES: "CUSTOMER_ADVANCES";
        SUPPLIER_ADVANCES: "SUPPLIER_ADVANCES";
        OWNERS_CAPITAL: "OWNERS_CAPITAL";
        OWNERS_DRAWINGS: "OWNERS_DRAWINGS";
        RETAINED_EARNINGS: "RETAINED_EARNINGS";
        FIXED_ASSETS: "FIXED_ASSETS";
        ACCUMULATED_DEPRECIATION: "ACCUMULATED_DEPRECIATION";
        DEPRECIATION_EXPENSE: "DEPRECIATION_EXPENSE";
        SALARIES: "SALARIES";
        RENT: "RENT";
        UTILITIES: "UTILITIES";
        DELIVERY_EXPENSE: "DELIVERY_EXPENSE";
        MARKETING: "MARKETING";
        MAINTENANCE: "MAINTENANCE";
        BANK_FEES: "BANK_FEES";
        GENERAL_EXPENSES: "GENERAL_EXPENSES";
        PREPAID_EXPENSES: "PREPAID_EXPENSES";
        LONG_TERM_LOANS: "LONG_TERM_LOANS";
        INVENTORY_VALUATION_ADJUSTMENT: "INVENTORY_VALUATION_ADJUSTMENT";
        PURCHASE_PRICE_VARIANCE: "PURCHASE_PRICE_VARIANCE";
    }>;
    accountId: z.ZodString;
    accountCode: z.ZodString;
    accountName: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type AccountMappingDto = z.infer<typeof AccountMappingDtoSchema>;
export declare const AccountMappingListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        key: z.ZodEnum<{
            CASH: "CASH";
            BANK: "BANK";
            ACCOUNTS_RECEIVABLE: "ACCOUNTS_RECEIVABLE";
            ACCOUNTS_PAYABLE: "ACCOUNTS_PAYABLE";
            INVENTORY_ASSET: "INVENTORY_ASSET";
            INVENTORY_IN_TRANSIT: "INVENTORY_IN_TRANSIT";
            INPUT_TAX: "INPUT_TAX";
            OUTPUT_TAX: "OUTPUT_TAX";
            SALES_REVENUE: "SALES_REVENUE";
            OTHER_REVENUE: "OTHER_REVENUE";
            SALES_RETURNS: "SALES_RETURNS";
            SALES_DISCOUNTS: "SALES_DISCOUNTS";
            COST_OF_GOODS_SOLD: "COST_OF_GOODS_SOLD";
            INVENTORY_WRITE_OFF: "INVENTORY_WRITE_OFF";
            INVENTORY_SHRINKAGE: "INVENTORY_SHRINKAGE";
            OPENING_BALANCE_EQUITY: "OPENING_BALANCE_EQUITY";
            GOODS_RECEIVED_NOT_INVOICED: "GOODS_RECEIVED_NOT_INVOICED";
            CUSTOMER_ADVANCES: "CUSTOMER_ADVANCES";
            SUPPLIER_ADVANCES: "SUPPLIER_ADVANCES";
            OWNERS_CAPITAL: "OWNERS_CAPITAL";
            OWNERS_DRAWINGS: "OWNERS_DRAWINGS";
            RETAINED_EARNINGS: "RETAINED_EARNINGS";
            FIXED_ASSETS: "FIXED_ASSETS";
            ACCUMULATED_DEPRECIATION: "ACCUMULATED_DEPRECIATION";
            DEPRECIATION_EXPENSE: "DEPRECIATION_EXPENSE";
            SALARIES: "SALARIES";
            RENT: "RENT";
            UTILITIES: "UTILITIES";
            DELIVERY_EXPENSE: "DELIVERY_EXPENSE";
            MARKETING: "MARKETING";
            MAINTENANCE: "MAINTENANCE";
            BANK_FEES: "BANK_FEES";
            GENERAL_EXPENSES: "GENERAL_EXPENSES";
            PREPAID_EXPENSES: "PREPAID_EXPENSES";
            LONG_TERM_LOANS: "LONG_TERM_LOANS";
            INVENTORY_VALUATION_ADJUSTMENT: "INVENTORY_VALUATION_ADJUSTMENT";
            PURCHASE_PRICE_VARIANCE: "PURCHASE_PRICE_VARIANCE";
        }>;
        accountId: z.ZodString;
        accountCode: z.ZodString;
        accountName: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type AccountMappingListResponse = z.infer<typeof AccountMappingListResponseSchema>;
export declare const UpdateAccountMappingSchema: z.ZodObject<{
    accountId: z.ZodString;
}, z.core.$strip>;
export type UpdateAccountMappingInput = z.infer<typeof UpdateAccountMappingSchema>;
export declare const JournalLineInputSchema: z.ZodObject<{
    accountId: z.ZodString;
    debit: z.ZodDefault<z.ZodString>;
    credit: z.ZodDefault<z.ZodString>;
    description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export type JournalLineInput = z.infer<typeof JournalLineInputSchema>;
/** A manual entry. It is created as a DRAFT and posted by a separate call. */
export declare const CreateJournalEntrySchema: z.ZodObject<{
    date: z.ZodString;
    description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    lines: z.ZodArray<z.ZodObject<{
        accountId: z.ZodString;
        debit: z.ZodDefault<z.ZodString>;
        credit: z.ZodDefault<z.ZodString>;
        description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type CreateJournalEntryInput = z.infer<typeof CreateJournalEntrySchema>;
export declare const UpdateJournalEntrySchema: z.ZodObject<{
    date: z.ZodOptional<z.ZodString>;
    description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    lines: z.ZodOptional<z.ZodArray<z.ZodObject<{
        accountId: z.ZodString;
        debit: z.ZodDefault<z.ZodString>;
        credit: z.ZodDefault<z.ZodString>;
        description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    }, z.core.$strip>>>;
}, z.core.$strip>;
export type UpdateJournalEntryInput = z.infer<typeof UpdateJournalEntrySchema>;
export declare const ReverseJournalEntrySchema: z.ZodObject<{
    date: z.ZodOptional<z.ZodString>;
    description: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type ReverseJournalEntryInput = z.infer<typeof ReverseJournalEntrySchema>;
export declare const JournalEntryLineDtoSchema: z.ZodObject<{
    id: z.ZodString;
    lineNo: z.ZodNumber;
    accountId: z.ZodString;
    description: z.ZodNullable<z.ZodString>;
    debit: z.ZodString;
    credit: z.ZodString;
}, z.core.$strip>;
export type JournalEntryLineDto = z.infer<typeof JournalEntryLineDtoSchema>;
export declare const JournalEntryListItemDtoSchema: z.ZodObject<{
    id: z.ZodString;
    orgId: z.ZodString;
    entryNumber: z.ZodString;
    date: z.ZodString;
    description: z.ZodNullable<z.ZodString>;
    status: z.ZodEnum<{
        DRAFT: "DRAFT";
        POSTED: "POSTED";
        REVERSED: "REVERSED";
    }>;
    currency: z.ZodString;
    sourceType: z.ZodNullable<z.ZodString>;
    sourceId: z.ZodNullable<z.ZodString>;
    sourceRef: z.ZodNullable<z.ZodString>;
    reversalOfId: z.ZodNullable<z.ZodString>;
    reversedById: z.ZodNullable<z.ZodString>;
    totalDebit: z.ZodString;
    totalCredit: z.ZodString;
    createdBy: z.ZodNullable<z.ZodString>;
    postedAt: z.ZodNullable<z.ZodString>;
    postedBy: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type JournalEntryListItemDto = z.infer<typeof JournalEntryListItemDtoSchema>;
export declare const JournalEntryDtoSchema: z.ZodObject<{
    id: z.ZodString;
    orgId: z.ZodString;
    entryNumber: z.ZodString;
    date: z.ZodString;
    description: z.ZodNullable<z.ZodString>;
    status: z.ZodEnum<{
        DRAFT: "DRAFT";
        POSTED: "POSTED";
        REVERSED: "REVERSED";
    }>;
    currency: z.ZodString;
    sourceType: z.ZodNullable<z.ZodString>;
    sourceId: z.ZodNullable<z.ZodString>;
    sourceRef: z.ZodNullable<z.ZodString>;
    reversalOfId: z.ZodNullable<z.ZodString>;
    reversedById: z.ZodNullable<z.ZodString>;
    totalDebit: z.ZodString;
    totalCredit: z.ZodString;
    createdBy: z.ZodNullable<z.ZodString>;
    postedAt: z.ZodNullable<z.ZodString>;
    postedBy: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
    lines: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        lineNo: z.ZodNumber;
        accountId: z.ZodString;
        description: z.ZodNullable<z.ZodString>;
        debit: z.ZodString;
        credit: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type JournalEntryDto = z.infer<typeof JournalEntryDtoSchema>;
export declare const DeleteJournalEntryResponseSchema: z.ZodObject<{
    id: z.ZodString;
}, z.core.$strip>;
export type DeleteJournalEntryResponse = z.infer<typeof DeleteJournalEntryResponseSchema>;
export declare const JournalEntryOffsetListQuerySchema: z.ZodObject<{
    page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    pageSize: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    status: z.ZodOptional<z.ZodEnum<{
        DRAFT: "DRAFT";
        POSTED: "POSTED";
        REVERSED: "REVERSED";
    }>>;
    from: z.ZodOptional<z.ZodString>;
    to: z.ZodOptional<z.ZodString>;
    sourceType: z.ZodOptional<z.ZodString>;
    accountId: z.ZodOptional<z.ZodString>;
    search: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type JournalEntryOffsetListQuery = z.infer<typeof JournalEntryOffsetListQuerySchema>;
export declare const JournalEntryOffsetListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        orgId: z.ZodString;
        entryNumber: z.ZodString;
        date: z.ZodString;
        description: z.ZodNullable<z.ZodString>;
        status: z.ZodEnum<{
            DRAFT: "DRAFT";
            POSTED: "POSTED";
            REVERSED: "REVERSED";
        }>;
        currency: z.ZodString;
        sourceType: z.ZodNullable<z.ZodString>;
        sourceId: z.ZodNullable<z.ZodString>;
        sourceRef: z.ZodNullable<z.ZodString>;
        reversalOfId: z.ZodNullable<z.ZodString>;
        reversedById: z.ZodNullable<z.ZodString>;
        totalDebit: z.ZodString;
        totalCredit: z.ZodString;
        createdBy: z.ZodNullable<z.ZodString>;
        postedAt: z.ZodNullable<z.ZodString>;
        postedBy: z.ZodNullable<z.ZodString>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>>;
    page: z.ZodNumber;
    pageSize: z.ZodNumber;
    total: z.ZodNumber;
}, z.core.$strip>;
export type JournalEntryOffsetListResponse = z.infer<typeof JournalEntryOffsetListResponseSchema>;
/**
 * Existing positions when the organization starts: debit the assets, credit the liabilities. The
 * service adds the balancing line on Opening Balance Equity, so the caller never has to.
 */
export declare const PostOpeningBalancesSchema: z.ZodObject<{
    date: z.ZodString;
    description: z.ZodOptional<z.ZodString>;
    lines: z.ZodArray<z.ZodObject<{
        accountId: z.ZodString;
        debit: z.ZodDefault<z.ZodString>;
        credit: z.ZodDefault<z.ZodString>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type PostOpeningBalancesInput = z.infer<typeof PostOpeningBalancesSchema>;
/** Opening stock posted by the item workflow. `amountMinor` is the value the stock ledger posted. */
export declare const PostInventoryOpeningBalanceSchema: z.ZodObject<{
    sourceType: z.ZodLiteral<"item_opening">;
    sourceId: z.ZodString;
    sourceRef: z.ZodString;
    postedAt: z.ZodString;
    amountMinor: z.ZodString;
    currency: z.ZodString;
}, z.core.$strip>;
export type PostInventoryOpeningBalanceInput = z.infer<typeof PostInventoryOpeningBalanceSchema>;
/** Where cash lands or leaves from. */
export declare const ACCOUNTING_PAYMENT_METHODS: readonly ["cash", "bank"];
export type AccountingPaymentMethod = (typeof ACCOUNTING_PAYMENT_METHODS)[number];
/** How a sale is settled: on account, or straight into cash or the bank. */
export declare const ACCOUNTING_SALE_SETTLEMENTS: readonly ["receivable", "cash", "bank"];
export type AccountingSaleSettlement = (typeof ACCOUNTING_SALE_SETTLEMENTS)[number];
/** What happened to stock outside a sale or purchase. */
export declare const ACCOUNTING_INVENTORY_ADJUSTMENT_KINDS: readonly ["shortage", "damage", "value_decrease", "value_increase"];
export type AccountingInventoryAdjustmentKind = (typeof ACCOUNTING_INVENTORY_ADJUSTMENT_KINDS)[number];
/**
 * One business event that needs a journal. The posting module passes amounts the operational
 * modules computed (stock valuation comes from the stock ledger, never from here); accounting only
 * decides which accounts they hit. Partial settlements post the amount actually paid.
 */
export declare const PostBusinessEventSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    goodsMinor: z.ZodString;
    sourceId: z.ZodString;
    sourceRef: z.ZodOptional<z.ZodString>;
    date: z.ZodString;
    description: z.ZodOptional<z.ZodString>;
    event: z.ZodLiteral<"goods_receipt">;
}, z.core.$strip>, z.ZodObject<{
    receivedGoodsMinor: z.ZodString;
    invoicedGoodsMinor: z.ZodString;
    taxMinor: z.ZodDefault<z.ZodString>;
    sourceId: z.ZodString;
    sourceRef: z.ZodOptional<z.ZodString>;
    date: z.ZodString;
    description: z.ZodOptional<z.ZodString>;
    event: z.ZodLiteral<"supplier_invoice">;
}, z.core.$strip>, z.ZodObject<{
    goodsMinor: z.ZodString;
    taxMinor: z.ZodDefault<z.ZodString>;
    sourceId: z.ZodString;
    sourceRef: z.ZodOptional<z.ZodString>;
    date: z.ZodString;
    description: z.ZodOptional<z.ZodString>;
    event: z.ZodLiteral<"purchase_invoice">;
}, z.core.$strip>, z.ZodObject<{
    goodsMinor: z.ZodString;
    inventoryCostMinor: z.ZodOptional<z.ZodString>;
    taxMinor: z.ZodDefault<z.ZodString>;
    sourceId: z.ZodString;
    sourceRef: z.ZodOptional<z.ZodString>;
    date: z.ZodString;
    description: z.ZodOptional<z.ZodString>;
    event: z.ZodLiteral<"supplier_return">;
}, z.core.$strip>, z.ZodObject<{
    inventoryCostMinor: z.ZodString;
    sourceId: z.ZodString;
    sourceRef: z.ZodOptional<z.ZodString>;
    date: z.ZodString;
    description: z.ZodOptional<z.ZodString>;
    event: z.ZodLiteral<"supplier_return_goods">;
}, z.core.$strip>, z.ZodObject<{
    goodsMinor: z.ZodString;
    inventoryCostMinor: z.ZodString;
    taxMinor: z.ZodDefault<z.ZodString>;
    sourceId: z.ZodString;
    sourceRef: z.ZodOptional<z.ZodString>;
    date: z.ZodString;
    description: z.ZodOptional<z.ZodString>;
    event: z.ZodLiteral<"supplier_credit_note">;
}, z.core.$strip>, z.ZodObject<{
    amountMinor: z.ZodString;
    capitalize: z.ZodBoolean;
    sourceId: z.ZodString;
    sourceRef: z.ZodOptional<z.ZodString>;
    date: z.ZodString;
    description: z.ZodOptional<z.ZodString>;
    event: z.ZodLiteral<"landed_cost">;
}, z.core.$strip>, z.ZodObject<{
    grossRevenueMinor: z.ZodString;
    discountMinor: z.ZodDefault<z.ZodString>;
    taxMinor: z.ZodDefault<z.ZodString>;
    settlement: z.ZodEnum<{
        cash: "cash";
        bank: "bank";
        receivable: "receivable";
    }>;
    sourceId: z.ZodString;
    sourceRef: z.ZodOptional<z.ZodString>;
    date: z.ZodString;
    description: z.ZodOptional<z.ZodString>;
    event: z.ZodLiteral<"sale_revenue">;
}, z.core.$strip>, z.ZodObject<{
    costMinor: z.ZodString;
    sourceId: z.ZodString;
    sourceRef: z.ZodOptional<z.ZodString>;
    date: z.ZodString;
    description: z.ZodOptional<z.ZodString>;
    event: z.ZodLiteral<"sale_cost">;
}, z.core.$strip>, z.ZodObject<{
    netMinor: z.ZodString;
    taxMinor: z.ZodDefault<z.ZodString>;
    settlement: z.ZodEnum<{
        cash: "cash";
        bank: "bank";
        receivable: "receivable";
    }>;
    sourceId: z.ZodString;
    sourceRef: z.ZodOptional<z.ZodString>;
    date: z.ZodString;
    description: z.ZodOptional<z.ZodString>;
    event: z.ZodLiteral<"sale_return_revenue">;
}, z.core.$strip>, z.ZodObject<{
    costMinor: z.ZodString;
    condition: z.ZodEnum<{
        restock: "restock";
        write_off: "write_off";
    }>;
    sourceId: z.ZodString;
    sourceRef: z.ZodOptional<z.ZodString>;
    date: z.ZodString;
    description: z.ZodOptional<z.ZodString>;
    event: z.ZodLiteral<"sale_return_inventory">;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodEnum<{
        shortage: "shortage";
        damage: "damage";
        value_decrease: "value_decrease";
        value_increase: "value_increase";
    }>;
    amountMinor: z.ZodString;
    sourceId: z.ZodString;
    sourceRef: z.ZodOptional<z.ZodString>;
    date: z.ZodString;
    description: z.ZodOptional<z.ZodString>;
    event: z.ZodLiteral<"inventory_adjustment">;
}, z.core.$strip>, z.ZodObject<{
    amountMinor: z.ZodString;
    method: z.ZodEnum<{
        cash: "cash";
        bank: "bank";
    }>;
    sourceId: z.ZodString;
    sourceRef: z.ZodOptional<z.ZodString>;
    date: z.ZodString;
    description: z.ZodOptional<z.ZodString>;
    event: z.ZodLiteral<"customer_payment">;
}, z.core.$strip>, z.ZodObject<{
    amountMinor: z.ZodString;
    method: z.ZodEnum<{
        cash: "cash";
        bank: "bank";
    }>;
    sourceId: z.ZodString;
    sourceRef: z.ZodOptional<z.ZodString>;
    date: z.ZodString;
    description: z.ZodOptional<z.ZodString>;
    event: z.ZodLiteral<"supplier_payment">;
}, z.core.$strip>, z.ZodObject<{
    amountMinor: z.ZodString;
    method: z.ZodEnum<{
        cash: "cash";
        bank: "bank";
    }>;
    sourceId: z.ZodString;
    sourceRef: z.ZodOptional<z.ZodString>;
    date: z.ZodString;
    description: z.ZodOptional<z.ZodString>;
    event: z.ZodLiteral<"customer_advance">;
}, z.core.$strip>, z.ZodObject<{
    amountMinor: z.ZodString;
    method: z.ZodEnum<{
        cash: "cash";
        bank: "bank";
    }>;
    sourceId: z.ZodString;
    sourceRef: z.ZodOptional<z.ZodString>;
    date: z.ZodString;
    description: z.ZodOptional<z.ZodString>;
    event: z.ZodLiteral<"supplier_advance">;
}, z.core.$strip>], "event">;
export type PostBusinessEventInput = z.infer<typeof PostBusinessEventSchema>;
export declare const CreateAccountingPeriodSchema: z.ZodObject<{
    name: z.ZodString;
    startDate: z.ZodString;
    endDate: z.ZodString;
}, z.core.$strip>;
export type CreateAccountingPeriodInput = z.infer<typeof CreateAccountingPeriodSchema>;
export declare const AccountingPeriodDtoSchema: z.ZodObject<{
    id: z.ZodString;
    orgId: z.ZodString;
    name: z.ZodString;
    startDate: z.ZodString;
    endDate: z.ZodString;
    status: z.ZodEnum<{
        OPEN: "OPEN";
        CLOSED: "CLOSED";
    }>;
    closedAt: z.ZodNullable<z.ZodString>;
    closedBy: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type AccountingPeriodDto = z.infer<typeof AccountingPeriodDtoSchema>;
export declare const AccountingPeriodListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        orgId: z.ZodString;
        name: z.ZodString;
        startDate: z.ZodString;
        endDate: z.ZodString;
        status: z.ZodEnum<{
            OPEN: "OPEN";
            CLOSED: "CLOSED";
        }>;
        closedAt: z.ZodNullable<z.ZodString>;
        closedBy: z.ZodNullable<z.ZodString>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type AccountingPeriodListResponse = z.infer<typeof AccountingPeriodListResponseSchema>;
export declare const ReportLineSchema: z.ZodObject<{
    accountId: z.ZodString;
    code: z.ZodString;
    name: z.ZodString;
    amount: z.ZodString;
}, z.core.$strip>;
export type ReportLine = z.infer<typeof ReportLineSchema>;
/** General ledger of one account, oldest first, with a running balance on the account's normal side. */
export declare const GeneralLedgerQuerySchema: z.ZodObject<{
    accountId: z.ZodString;
    from: z.ZodOptional<z.ZodString>;
    to: z.ZodOptional<z.ZodString>;
    page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    pageSize: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
}, z.core.$strip>;
export type GeneralLedgerQuery = z.infer<typeof GeneralLedgerQuerySchema>;
export declare const GeneralLedgerLineSchema: z.ZodObject<{
    entryId: z.ZodString;
    entryNumber: z.ZodString;
    date: z.ZodString;
    description: z.ZodNullable<z.ZodString>;
    sourceType: z.ZodNullable<z.ZodString>;
    sourceRef: z.ZodNullable<z.ZodString>;
    debit: z.ZodString;
    credit: z.ZodString;
    balance: z.ZodString;
}, z.core.$strip>;
export type GeneralLedgerLine = z.infer<typeof GeneralLedgerLineSchema>;
export declare const GeneralLedgerResponseSchema: z.ZodObject<{
    account: z.ZodObject<{
        accountId: z.ZodString;
        code: z.ZodString;
        name: z.ZodString;
        type: z.ZodEnum<{
            ASSET: "ASSET";
            LIABILITY: "LIABILITY";
            EQUITY: "EQUITY";
            REVENUE: "REVENUE";
            EXPENSE: "EXPENSE";
        }>;
        normalBalance: z.ZodEnum<{
            DEBIT: "DEBIT";
            CREDIT: "CREDIT";
        }>;
    }, z.core.$strip>;
    currency: z.ZodString;
    from: z.ZodNullable<z.ZodString>;
    to: z.ZodNullable<z.ZodString>;
    openingBalance: z.ZodString;
    closingBalance: z.ZodString;
    totalDebit: z.ZodString;
    totalCredit: z.ZodString;
    lines: z.ZodArray<z.ZodObject<{
        entryId: z.ZodString;
        entryNumber: z.ZodString;
        date: z.ZodString;
        description: z.ZodNullable<z.ZodString>;
        sourceType: z.ZodNullable<z.ZodString>;
        sourceRef: z.ZodNullable<z.ZodString>;
        debit: z.ZodString;
        credit: z.ZodString;
        balance: z.ZodString;
    }, z.core.$strip>>;
    page: z.ZodNumber;
    pageSize: z.ZodNumber;
    total: z.ZodNumber;
}, z.core.$strip>;
export type GeneralLedgerResponse = z.infer<typeof GeneralLedgerResponseSchema>;
/** Cumulative balances up to a date. */
export declare const TrialBalanceQuerySchema: z.ZodObject<{
    asOf: z.ZodOptional<z.ZodString>;
    includeZero: z.ZodOptional<z.ZodPipe<z.ZodEnum<{
        true: "true";
        false: "false";
    }>, z.ZodTransform<boolean, "true" | "false">>>;
}, z.core.$strip>;
export type TrialBalanceQuery = z.infer<typeof TrialBalanceQuerySchema>;
export declare const TrialBalanceRowSchema: z.ZodObject<{
    accountId: z.ZodString;
    code: z.ZodString;
    name: z.ZodString;
    type: z.ZodEnum<{
        ASSET: "ASSET";
        LIABILITY: "LIABILITY";
        EQUITY: "EQUITY";
        REVENUE: "REVENUE";
        EXPENSE: "EXPENSE";
    }>;
    normalBalance: z.ZodEnum<{
        DEBIT: "DEBIT";
        CREDIT: "CREDIT";
    }>;
    parentId: z.ZodNullable<z.ZodString>;
    debit: z.ZodString;
    credit: z.ZodString;
}, z.core.$strip>;
export type TrialBalanceRow = z.infer<typeof TrialBalanceRowSchema>;
export declare const TrialBalanceResponseSchema: z.ZodObject<{
    asOf: z.ZodString;
    currency: z.ZodString;
    rows: z.ZodArray<z.ZodObject<{
        accountId: z.ZodString;
        code: z.ZodString;
        name: z.ZodString;
        type: z.ZodEnum<{
            ASSET: "ASSET";
            LIABILITY: "LIABILITY";
            EQUITY: "EQUITY";
            REVENUE: "REVENUE";
            EXPENSE: "EXPENSE";
        }>;
        normalBalance: z.ZodEnum<{
            DEBIT: "DEBIT";
            CREDIT: "CREDIT";
        }>;
        parentId: z.ZodNullable<z.ZodString>;
        debit: z.ZodString;
        credit: z.ZodString;
    }, z.core.$strip>>;
    groups: z.ZodArray<z.ZodObject<{
        accountId: z.ZodString;
        code: z.ZodString;
        name: z.ZodString;
        type: z.ZodEnum<{
            ASSET: "ASSET";
            LIABILITY: "LIABILITY";
            EQUITY: "EQUITY";
            REVENUE: "REVENUE";
            EXPENSE: "EXPENSE";
        }>;
        normalBalance: z.ZodEnum<{
            DEBIT: "DEBIT";
            CREDIT: "CREDIT";
        }>;
        parentId: z.ZodNullable<z.ZodString>;
        debit: z.ZodString;
        credit: z.ZodString;
    }, z.core.$strip>>;
    totalDebit: z.ZodString;
    totalCredit: z.ZodString;
    isBalanced: z.ZodBoolean;
}, z.core.$strip>;
export type TrialBalanceResponse = z.infer<typeof TrialBalanceResponseSchema>;
export declare const ProfitAndLossQuerySchema: z.ZodObject<{
    from: z.ZodString;
    to: z.ZodString;
}, z.core.$strip>;
export type ProfitAndLossQuery = z.infer<typeof ProfitAndLossQuerySchema>;
export declare const ProfitAndLossResponseSchema: z.ZodObject<{
    from: z.ZodString;
    to: z.ZodString;
    currency: z.ZodString;
    revenue: z.ZodArray<z.ZodObject<{
        accountId: z.ZodString;
        code: z.ZodString;
        name: z.ZodString;
        amount: z.ZodString;
    }, z.core.$strip>>;
    netRevenue: z.ZodString;
    costOfGoodsSold: z.ZodArray<z.ZodObject<{
        accountId: z.ZodString;
        code: z.ZodString;
        name: z.ZodString;
        amount: z.ZodString;
    }, z.core.$strip>>;
    totalCostOfGoodsSold: z.ZodString;
    grossProfit: z.ZodString;
    operatingExpenses: z.ZodArray<z.ZodObject<{
        accountId: z.ZodString;
        code: z.ZodString;
        name: z.ZodString;
        amount: z.ZodString;
    }, z.core.$strip>>;
    totalOperatingExpenses: z.ZodString;
    netProfit: z.ZodString;
}, z.core.$strip>;
export type ProfitAndLossResponse = z.infer<typeof ProfitAndLossResponseSchema>;
export declare const BalanceSheetQuerySchema: z.ZodObject<{
    asOf: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type BalanceSheetQuery = z.infer<typeof BalanceSheetQuerySchema>;
declare const BalanceSheetSectionSchema: z.ZodObject<{
    lines: z.ZodArray<z.ZodObject<{
        accountId: z.ZodString;
        code: z.ZodString;
        name: z.ZodString;
        amount: z.ZodString;
    }, z.core.$strip>>;
    total: z.ZodString;
}, z.core.$strip>;
export type BalanceSheetSection = z.infer<typeof BalanceSheetSectionSchema>;
export declare const BalanceSheetResponseSchema: z.ZodObject<{
    asOf: z.ZodString;
    currency: z.ZodString;
    currentAssets: z.ZodObject<{
        lines: z.ZodArray<z.ZodObject<{
            accountId: z.ZodString;
            code: z.ZodString;
            name: z.ZodString;
            amount: z.ZodString;
        }, z.core.$strip>>;
        total: z.ZodString;
    }, z.core.$strip>;
    nonCurrentAssets: z.ZodObject<{
        lines: z.ZodArray<z.ZodObject<{
            accountId: z.ZodString;
            code: z.ZodString;
            name: z.ZodString;
            amount: z.ZodString;
        }, z.core.$strip>>;
        total: z.ZodString;
    }, z.core.$strip>;
    totalAssets: z.ZodString;
    currentLiabilities: z.ZodObject<{
        lines: z.ZodArray<z.ZodObject<{
            accountId: z.ZodString;
            code: z.ZodString;
            name: z.ZodString;
            amount: z.ZodString;
        }, z.core.$strip>>;
        total: z.ZodString;
    }, z.core.$strip>;
    longTermLiabilities: z.ZodObject<{
        lines: z.ZodArray<z.ZodObject<{
            accountId: z.ZodString;
            code: z.ZodString;
            name: z.ZodString;
            amount: z.ZodString;
        }, z.core.$strip>>;
        total: z.ZodString;
    }, z.core.$strip>;
    totalLiabilities: z.ZodString;
    equity: z.ZodObject<{
        lines: z.ZodArray<z.ZodObject<{
            accountId: z.ZodString;
            code: z.ZodString;
            name: z.ZodString;
            amount: z.ZodString;
        }, z.core.$strip>>;
        total: z.ZodString;
        currentPeriodEarnings: z.ZodString;
    }, z.core.$strip>;
    totalLiabilitiesAndEquity: z.ZodString;
    isBalanced: z.ZodBoolean;
}, z.core.$strip>;
export type BalanceSheetResponse = z.infer<typeof BalanceSheetResponseSchema>;
export {};
//# sourceMappingURL=schemas.d.ts.map