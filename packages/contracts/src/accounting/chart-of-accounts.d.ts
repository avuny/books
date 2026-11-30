import { type AccountMappingKey, type AccountNormalBalance, type AccountType } from "./constants.js";
/**
 * THE default chart of accounts. Single source of truth: the API initializer reads this list for every
 * new organization (and for the idempotent backfill), nothing else may re-declare an account.
 *
 * Rules:
 *  - `systemKey` is the stable identity of an account. Names and codes may be edited by the
 *    organization, the system key never changes, so mappings and reports keep working.
 *  - parents are listed BEFORE their children (the initializer creates rows in this order and resolves
 *    `parentSystemKey` to an id); the test in chart-of-accounts.test.ts enforces it.
 *  - parent accounts never allow direct posting.
 *  - contra accounts carry the opposite normal balance of their type.
 */
export interface DefaultAccountDefinition {
    code: string;
    name: string;
    systemKey: string | null;
    type: AccountType;
    normalBalance: AccountNormalBalance;
    parentSystemKey: string | null;
    allowPosting: boolean;
}
export declare const DEFAULT_ACCOUNTS: readonly [{
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}, {
    readonly code: string;
    readonly name: string;
    readonly systemKey: string;
    readonly type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
    readonly normalBalance: "DEBIT" | "CREDIT";
    readonly parentSystemKey: string | null;
    readonly allowPosting: boolean;
}];
/** The stable identity of every default account, e.g. "CASH" | "CURRENT_ASSETS". */
export type AccountSystemKey = (typeof DEFAULT_ACCOUNTS)[number]["systemKey"];
/** System keys of the structural parents the reports classify by. */
export declare const ACCOUNTING_SECTION_KEYS: {
    readonly CURRENT_ASSETS: "CURRENT_ASSETS";
    readonly NON_CURRENT_ASSETS: "NON_CURRENT_ASSETS";
    readonly CURRENT_LIABILITIES: "CURRENT_LIABILITIES";
    readonly LONG_TERM_LIABILITIES: "LONG_TERM_LIABILITIES";
    readonly COST_OF_SALES: "COST_OF_SALES";
};
export interface DefaultAccountMappingDefinition {
    key: AccountMappingKey;
    accountSystemKey: AccountSystemKey;
}
/** Which account plays each posting role in a new organization. An organization may remap any of them. */
export declare const DEFAULT_ACCOUNT_MAPPINGS: readonly [{
    readonly key: "CASH";
    readonly accountSystemKey: "CASH";
}, {
    readonly key: "BANK";
    readonly accountSystemKey: "BANK";
}, {
    readonly key: "ACCOUNTS_RECEIVABLE";
    readonly accountSystemKey: "ACCOUNTS_RECEIVABLE";
}, {
    readonly key: "ACCOUNTS_PAYABLE";
    readonly accountSystemKey: "ACCOUNTS_PAYABLE";
}, {
    readonly key: "INVENTORY_ASSET";
    readonly accountSystemKey: "INVENTORY_ASSET";
}, {
    readonly key: "INVENTORY_IN_TRANSIT";
    readonly accountSystemKey: "INVENTORY_IN_TRANSIT";
}, {
    readonly key: "INPUT_TAX";
    readonly accountSystemKey: "INPUT_TAX";
}, {
    readonly key: "OUTPUT_TAX";
    readonly accountSystemKey: "OUTPUT_TAX";
}, {
    readonly key: "SALES_REVENUE";
    readonly accountSystemKey: "SALES_REVENUE";
}, {
    readonly key: "OTHER_REVENUE";
    readonly accountSystemKey: "OTHER_REVENUE";
}, {
    readonly key: "SALES_RETURNS";
    readonly accountSystemKey: "SALES_RETURNS";
}, {
    readonly key: "SALES_DISCOUNTS";
    readonly accountSystemKey: "SALES_DISCOUNTS";
}, {
    readonly key: "COST_OF_GOODS_SOLD";
    readonly accountSystemKey: "COST_OF_GOODS_SOLD";
}, {
    readonly key: "INVENTORY_WRITE_OFF";
    readonly accountSystemKey: "INVENTORY_WRITE_OFF";
}, {
    readonly key: "INVENTORY_SHRINKAGE";
    readonly accountSystemKey: "INVENTORY_SHRINKAGE";
}, {
    readonly key: "OPENING_BALANCE_EQUITY";
    readonly accountSystemKey: "OPENING_BALANCE_EQUITY";
}, {
    readonly key: "GOODS_RECEIVED_NOT_INVOICED";
    readonly accountSystemKey: "GOODS_RECEIVED_NOT_INVOICED";
}, {
    readonly key: "CUSTOMER_ADVANCES";
    readonly accountSystemKey: "CUSTOMER_ADVANCES";
}, {
    readonly key: "SUPPLIER_ADVANCES";
    readonly accountSystemKey: "SUPPLIER_ADVANCES";
}, {
    readonly key: "OWNERS_CAPITAL";
    readonly accountSystemKey: "OWNERS_CAPITAL";
}, {
    readonly key: "OWNERS_DRAWINGS";
    readonly accountSystemKey: "OWNERS_DRAWINGS";
}, {
    readonly key: "RETAINED_EARNINGS";
    readonly accountSystemKey: "RETAINED_EARNINGS";
}, {
    readonly key: "FIXED_ASSETS";
    readonly accountSystemKey: "FIXED_ASSETS";
}, {
    readonly key: "ACCUMULATED_DEPRECIATION";
    readonly accountSystemKey: "ACCUMULATED_DEPRECIATION";
}, {
    readonly key: "DEPRECIATION_EXPENSE";
    readonly accountSystemKey: "DEPRECIATION_EXPENSE";
}, {
    readonly key: "SALARIES";
    readonly accountSystemKey: "SALARIES";
}, {
    readonly key: "RENT";
    readonly accountSystemKey: "RENT";
}, {
    readonly key: "UTILITIES";
    readonly accountSystemKey: "UTILITIES";
}, {
    readonly key: "DELIVERY_EXPENSE";
    readonly accountSystemKey: "DELIVERY_EXPENSE";
}, {
    readonly key: "MARKETING";
    readonly accountSystemKey: "MARKETING";
}, {
    readonly key: "MAINTENANCE";
    readonly accountSystemKey: "MAINTENANCE";
}, {
    readonly key: "BANK_FEES";
    readonly accountSystemKey: "BANK_FEES";
}, {
    readonly key: "GENERAL_EXPENSES";
    readonly accountSystemKey: "GENERAL_EXPENSES";
}, {
    readonly key: "PREPAID_EXPENSES";
    readonly accountSystemKey: "PREPAID_EXPENSES";
}, {
    readonly key: "LONG_TERM_LOANS";
    readonly accountSystemKey: "LONG_TERM_LOANS";
}, {
    readonly key: "INVENTORY_VALUATION_ADJUSTMENT";
    readonly accountSystemKey: "INVENTORY_VALUATION_ADJUSTMENT";
}, {
    readonly key: "PURCHASE_PRICE_VARIANCE";
    readonly accountSystemKey: "PURCHASE_PRICE_VARIANCE";
}];
/**
 * Which account types may play each role. Checked when a mapping is changed and again every time a
 * posting resolves its accounts, so a remapped account can never silently break a posting.
 */
export declare const ACCOUNT_MAPPING_ALLOWED_TYPES: {
    readonly CASH: readonly ["ASSET"];
    readonly BANK: readonly ["ASSET"];
    readonly ACCOUNTS_RECEIVABLE: readonly ["ASSET"];
    readonly ACCOUNTS_PAYABLE: readonly ["LIABILITY"];
    readonly INVENTORY_ASSET: readonly ["ASSET"];
    readonly INVENTORY_IN_TRANSIT: readonly ["ASSET"];
    readonly INPUT_TAX: readonly ["ASSET"];
    readonly OUTPUT_TAX: readonly ["LIABILITY"];
    readonly SALES_REVENUE: readonly ["REVENUE"];
    readonly OTHER_REVENUE: readonly ["REVENUE"];
    readonly SALES_RETURNS: readonly ["REVENUE"];
    readonly SALES_DISCOUNTS: readonly ["REVENUE"];
    readonly COST_OF_GOODS_SOLD: readonly ["EXPENSE"];
    readonly INVENTORY_WRITE_OFF: readonly ["EXPENSE"];
    readonly INVENTORY_SHRINKAGE: readonly ["EXPENSE"];
    readonly OPENING_BALANCE_EQUITY: readonly ["EQUITY"];
    readonly GOODS_RECEIVED_NOT_INVOICED: readonly ["LIABILITY"];
    readonly CUSTOMER_ADVANCES: readonly ["LIABILITY"];
    readonly SUPPLIER_ADVANCES: readonly ["ASSET"];
    readonly OWNERS_CAPITAL: readonly ["EQUITY"];
    readonly OWNERS_DRAWINGS: readonly ["EQUITY"];
    readonly RETAINED_EARNINGS: readonly ["EQUITY"];
    readonly FIXED_ASSETS: readonly ["ASSET"];
    readonly ACCUMULATED_DEPRECIATION: readonly ["ASSET"];
    readonly DEPRECIATION_EXPENSE: readonly ["EXPENSE"];
    readonly SALARIES: readonly ["EXPENSE"];
    readonly RENT: readonly ["EXPENSE"];
    readonly UTILITIES: readonly ["EXPENSE"];
    readonly DELIVERY_EXPENSE: readonly ["EXPENSE"];
    readonly MARKETING: readonly ["EXPENSE"];
    readonly MAINTENANCE: readonly ["EXPENSE"];
    readonly BANK_FEES: readonly ["EXPENSE"];
    readonly GENERAL_EXPENSES: readonly ["EXPENSE"];
    readonly PREPAID_EXPENSES: readonly ["ASSET"];
    readonly LONG_TERM_LOANS: readonly ["LIABILITY"];
    readonly INVENTORY_VALUATION_ADJUSTMENT: readonly ["EXPENSE"];
    readonly PURCHASE_PRICE_VARIANCE: readonly ["EXPENSE"];
};
/**
 * Roles every organization needs before its first automated posting works. initializeChartOfAccounts
 * fails (ACCOUNT_MAPPING_MISSING) when one of them cannot be resolved.
 */
export declare const REQUIRED_ACCOUNT_MAPPING_KEYS: readonly ["INVENTORY_ASSET", "OPENING_BALANCE_EQUITY", "COST_OF_GOODS_SOLD", "ACCOUNTS_RECEIVABLE", "ACCOUNTS_PAYABLE", "SALES_REVENUE", "CASH", "BANK"];
/**
 * Structural check of the default definitions, used by the contracts tests and by the initializer
 * before it writes anything. Returns human readable problems; an empty array means the chart is sound.
 */
export declare function validateDefaultChart(accounts?: readonly DefaultAccountDefinition[], mappings?: readonly DefaultAccountMappingDefinition[]): string[];
//# sourceMappingURL=chart-of-accounts.d.ts.map