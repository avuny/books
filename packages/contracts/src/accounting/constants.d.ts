/**
 * Accounting module constants. Limits that back a database check carry the constraint name.
 * Postgres cannot drop enum values, so every enum array below is append only.
 */
export declare const ACCOUNT_TYPES: readonly ["ASSET", "LIABILITY", "EQUITY", "REVENUE", "EXPENSE"];
export type AccountType = (typeof ACCOUNT_TYPES)[number];
export declare const ACCOUNT_NORMAL_BALANCES: readonly ["DEBIT", "CREDIT"];
export type AccountNormalBalance = (typeof ACCOUNT_NORMAL_BALANCES)[number];
/** Contra accounts may use the opposite side (Sales Returns: REVENUE / DEBIT). */
export declare const DEFAULT_NORMAL_BALANCE_BY_TYPE: {
    readonly ASSET: "DEBIT";
    readonly LIABILITY: "CREDIT";
    readonly EQUITY: "CREDIT";
    readonly REVENUE: "CREDIT";
    readonly EXPENSE: "DEBIT";
};
export declare const ACCOUNT_CODE_MIN_LENGTH = 1;
export declare const ACCOUNT_CODE_MAX_LENGTH = 20;
export declare const ACCOUNT_CODE_REGEX: RegExp;
export declare const ACCOUNT_NAME_MIN_LENGTH = 1;
export declare const ACCOUNT_NAME_MAX_LENGTH = 120;
export declare const ACCOUNT_DESCRIPTION_MAX_LENGTH = 500;
/** System keys are stable identities: UPPER_SNAKE_CASE (ck_account_system_key_fmt). */
export declare const ACCOUNT_SYSTEM_KEY_REGEX: RegExp;
export declare const ACCOUNT_SYSTEM_KEY_MAX_LENGTH = 64;
export declare const ACCOUNT_LIST_DEFAULT_PAGE_SIZE = 50;
export declare const ACCOUNT_LIST_MAX_PAGE_SIZE = 200;
/**
 * Posting roles. A business operation never names an account: it names a mapping key and the
 * organization decides which account plays that role. Append only (backs account_mapping_key).
 */
export declare const ACCOUNT_MAPPING_KEYS: readonly ["CASH", "BANK", "ACCOUNTS_RECEIVABLE", "ACCOUNTS_PAYABLE", "INVENTORY_ASSET", "INVENTORY_IN_TRANSIT", "INPUT_TAX", "OUTPUT_TAX", "SALES_REVENUE", "OTHER_REVENUE", "SALES_RETURNS", "SALES_DISCOUNTS", "COST_OF_GOODS_SOLD", "INVENTORY_WRITE_OFF", "INVENTORY_SHRINKAGE", "OPENING_BALANCE_EQUITY", "GOODS_RECEIVED_NOT_INVOICED", "CUSTOMER_ADVANCES", "SUPPLIER_ADVANCES", "OWNERS_CAPITAL", "OWNERS_DRAWINGS", "RETAINED_EARNINGS", "FIXED_ASSETS", "ACCUMULATED_DEPRECIATION", "DEPRECIATION_EXPENSE", "SALARIES", "RENT", "UTILITIES", "DELIVERY_EXPENSE", "MARKETING", "MAINTENANCE", "BANK_FEES", "GENERAL_EXPENSES", "PREPAID_EXPENSES", "LONG_TERM_LOANS", "INVENTORY_VALUATION_ADJUSTMENT", "PURCHASE_PRICE_VARIANCE"];
export type AccountMappingKey = (typeof ACCOUNT_MAPPING_KEYS)[number];
/** Append only (backs journal_entry_status). */
export declare const JOURNAL_ENTRY_STATUSES: readonly ["DRAFT", "POSTED", "REVERSED"];
export type JournalEntryStatus = (typeof JOURNAL_ENTRY_STATUSES)[number];
export declare const JOURNAL_ENTRY_NUMBER_PREFIX = "JE-";
export declare const JOURNAL_ENTRY_NUMBER_PAD = 6;
/** "JE-000001"; the sequence grows past the padding (ck_journal_entry_number_fmt). */
export declare const JOURNAL_ENTRY_NUMBER_REGEX: RegExp;
export declare const JOURNAL_ENTRY_DESCRIPTION_MAX_LENGTH = 500;
export declare const JOURNAL_ENTRY_SOURCE_TYPE_MAX_LENGTH = 40;
export declare const JOURNAL_ENTRY_SOURCE_TYPE_REGEX: RegExp;
export declare const JOURNAL_ENTRY_SOURCE_REF_MAX_LENGTH = 64;
export declare const JOURNAL_LINE_DESCRIPTION_MAX_LENGTH = 255;
export declare const JOURNAL_ENTRY_MIN_LINES = 2;
export declare const JOURNAL_ENTRY_MAX_LINES = 500;
export declare const JOURNAL_ENTRY_LIST_DEFAULT_PAGE_SIZE = 20;
export declare const JOURNAL_ENTRY_LIST_MAX_PAGE_SIZE = 100;
/**
 * Names of the automated postings. Sources are plain strings in the database so a new business
 * module never needs a migration; keep these names stable, they are part of the idempotency key.
 * A business event that produces two journals (a sale) uses two source types with the same id.
 */
export declare const ACCOUNTING_SOURCE_TYPES: {
    readonly OPENING_BALANCES: "opening_balances";
    readonly GOODS_RECEIPT: "goods_receipt";
    readonly SUPPLIER_INVOICE: "supplier_invoice";
    readonly PURCHASE_INVOICE: "purchase_invoice";
    readonly SUPPLIER_RETURN: "supplier_return";
    readonly SUPPLIER_RETURN_GOODS: "supplier_return_goods";
    readonly SUPPLIER_CREDIT_NOTE: "supplier_credit_note";
    readonly LANDED_COST: "landed_cost";
    readonly SALE_REVENUE: "sale_revenue";
    readonly SALE_COST: "sale_cost";
    readonly SALE_RETURN_REVENUE: "sale_return_revenue";
    readonly SALE_RETURN_INVENTORY: "sale_return_inventory";
    readonly INVENTORY_ADJUSTMENT: "inventory_adjustment";
    readonly CUSTOMER_PAYMENT: "customer_payment";
    readonly SUPPLIER_PAYMENT: "supplier_payment";
    readonly CUSTOMER_ADVANCE: "customer_advance";
    readonly SUPPLIER_ADVANCE: "supplier_advance";
};
export type AccountingSourceType = (typeof ACCOUNTING_SOURCE_TYPES)[keyof typeof ACCOUNTING_SOURCE_TYPES];
/**
 * Amounts travel as strings of integer minor units ("500000" = 5,000.00 in a two-decimal
 * currency). 15 digits keeps every stored line below 2^53 (money() is a bigint in number mode);
 * totals are always summed as BigInt.
 */
export declare const ACCOUNTING_AMOUNT_MAX_DIGITS = 15;
export declare const ACCOUNTING_AMOUNT_REGEX: RegExp;
export declare const ACCOUNTING_MAX_MINOR_AMOUNT = 999999999999999;
/** Append only (backs accounting_period_status). */
export declare const ACCOUNTING_PERIOD_STATUSES: readonly ["OPEN", "CLOSED"];
export type AccountingPeriodStatus = (typeof ACCOUNTING_PERIOD_STATUSES)[number];
export declare const ACCOUNTING_PERIOD_NAME_MIN_LENGTH = 1;
export declare const ACCOUNTING_PERIOD_NAME_MAX_LENGTH = 80;
export declare const GENERAL_LEDGER_DEFAULT_PAGE_SIZE = 100;
export declare const GENERAL_LEDGER_MAX_PAGE_SIZE = 500;
/** Journal entries that count in every report: drafts never do, reversed originals do (their reversal cancels them). */
export declare const REPORTABLE_JOURNAL_STATUSES: readonly ["POSTED", "REVERSED"];
/** Must match the events declared for the `accounting` module in the MODULES registry. */
export declare const ACCOUNTING_AUDIT_EVENTS: {
    readonly ACCOUNT_CREATED: "accounting.account_created";
    readonly ACCOUNT_UPDATED: "accounting.account_updated";
    readonly ACCOUNT_DELETED: "accounting.account_deleted";
    readonly MAPPING_CHANGED: "accounting.mapping_changed";
    readonly JOURNAL_CREATED: "accounting.journal_created";
    readonly JOURNAL_UPDATED: "accounting.journal_updated";
    readonly JOURNAL_DELETED: "accounting.journal_deleted";
    readonly JOURNAL_POSTED: "accounting.journal_posted";
    readonly JOURNAL_REVERSED: "accounting.journal_reversed";
    readonly PERIOD_CREATED: "accounting.period_created";
    readonly PERIOD_CLOSED: "accounting.period_closed";
};
//# sourceMappingURL=constants.d.ts.map