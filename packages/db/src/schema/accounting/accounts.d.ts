export declare const accountTypeEnum: import("drizzle-orm/pg-core").PgEnum<["ASSET", "LIABILITY", "EQUITY", "REVENUE", "EXPENSE"]>;
export declare const accountNormalBalanceEnum: import("drizzle-orm/pg-core").PgEnum<["DEBIT", "CREDIT"]>;
export declare const accountMappingKeyEnum: import("drizzle-orm/pg-core").PgEnum<["CASH", "BANK", "ACCOUNTS_RECEIVABLE", "ACCOUNTS_PAYABLE", "INVENTORY_ASSET", "INVENTORY_IN_TRANSIT", "INPUT_TAX", "OUTPUT_TAX", "SALES_REVENUE", "OTHER_REVENUE", "SALES_RETURNS", "SALES_DISCOUNTS", "COST_OF_GOODS_SOLD", "INVENTORY_WRITE_OFF", "INVENTORY_SHRINKAGE", "OPENING_BALANCE_EQUITY", "GOODS_RECEIVED_NOT_INVOICED", "CUSTOMER_ADVANCES", "SUPPLIER_ADVANCES", "OWNERS_CAPITAL", "OWNERS_DRAWINGS", "RETAINED_EARNINGS", "FIXED_ASSETS", "ACCUMULATED_DEPRECIATION", "DEPRECIATION_EXPENSE", "SALARIES", "RENT", "UTILITIES", "DELIVERY_EXPENSE", "MARKETING", "MAINTENANCE", "BANK_FEES", "GENERAL_EXPENSES", "PREPAID_EXPENSES", "LONG_TERM_LOANS", "INVENTORY_VALUATION_ADJUSTMENT", "PURCHASE_PRICE_VARIANCE"]>;
/**
 * ACCOUNTS: the chart of accounts of one organization, a tree of ledger accounts.
 * Flow: a new organization gets the default chart (contracts, DEFAULT_ACCOUNTS) in the same
 * transaction that creates it; accounts created by the organization sit next to the system ones.
 * Postings only ever reach accounts with allow_posting = true; parent accounts group and report.
 * Integrity: (org_id, id) is the FK target for the tree, the mappings and the journal lines; the
 * parent is an account of the same organization (composite self FK) and never the account itself;
 * a code is unique per organization ignoring case; a system key (the stable identity of a default
 * account, kept when the organization renames it) is unique per organization; the lengths and the
 * code and system key formats are checked from the shared contracts constants.
 * Not expressible here: that the parent has the same type and does not allow posting, that the tree
 * has no cycle, that a system account cannot be deleted or change type, that an account with journal
 * lines cannot be deleted or change type, and that a contra account carries the opposite normal
 * balance (all in the accounting service).
 */
export declare const accounts: import("drizzle-orm/pg-core").PgTableWithColumns<{
    name: "accounts";
    schema: undefined;
    columns: {
        createdAt: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "accounts";
            dataType: "date";
            columnType: "PgTimestamp";
            data: Date;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        updatedAt: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "accounts";
            dataType: "date";
            columnType: "PgTimestamp";
            data: Date;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        id: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "accounts";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: true;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        orgId: import("drizzle-orm/pg-core").PgColumn<{
            name: "org_id";
            tableName: "accounts";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        code: import("drizzle-orm/pg-core").PgColumn<{
            name: "code";
            tableName: "accounts";
            dataType: "string";
            columnType: "PgText";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: [string, ...string[]];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        name: import("drizzle-orm/pg-core").PgColumn<{
            name: "name";
            tableName: "accounts";
            dataType: "string";
            columnType: "PgText";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: [string, ...string[]];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        description: import("drizzle-orm/pg-core").PgColumn<{
            name: "description";
            tableName: "accounts";
            dataType: "string";
            columnType: "PgText";
            data: string;
            driverParam: string;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: [string, ...string[]];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        type: import("drizzle-orm/pg-core").PgColumn<{
            name: "type";
            tableName: "accounts";
            dataType: "string";
            columnType: "PgEnumColumn";
            data: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: ["ASSET", "LIABILITY", "EQUITY", "REVENUE", "EXPENSE"];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        normalBalance: import("drizzle-orm/pg-core").PgColumn<{
            name: "normal_balance";
            tableName: "accounts";
            dataType: "string";
            columnType: "PgEnumColumn";
            data: "DEBIT" | "CREDIT";
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: ["DEBIT", "CREDIT"];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        parentId: import("drizzle-orm/pg-core").PgColumn<{
            name: "parent_id";
            tableName: "accounts";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        systemKey: import("drizzle-orm/pg-core").PgColumn<{
            name: "system_key";
            tableName: "accounts";
            dataType: "string";
            columnType: "PgText";
            data: string;
            driverParam: string;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: [string, ...string[]];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        isActive: import("drizzle-orm/pg-core").PgColumn<{
            name: "is_active";
            tableName: "accounts";
            dataType: "boolean";
            columnType: "PgBoolean";
            data: boolean;
            driverParam: boolean;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        allowPosting: import("drizzle-orm/pg-core").PgColumn<{
            name: "allow_posting";
            tableName: "accounts";
            dataType: "boolean";
            columnType: "PgBoolean";
            data: boolean;
            driverParam: boolean;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
    };
    dialect: "pg";
}>;
export type Account = typeof accounts.$inferSelect;
export type NewAccount = typeof accounts.$inferInsert;
/**
 * ACCOUNT_MAPPINGS: which account plays each posting role (cash, accounts receivable, inventory,
 * cost of goods sold, ...) for one organization.
 * Flow: filled with the defaults when the organization is created; an administrator can point a role
 * at another account. Business modules never name an account: they name the role, and the posting
 * resolves it here.
 * Integrity: one row per (organization, role); the account belongs to the same organization
 * (composite FK, restrict, so a mapped account cannot be deleted).
 * Not expressible here: that the account allows posting, is active and has a type the role accepts
 * (contracts, ACCOUNT_MAPPING_ALLOWED_TYPES): the service checks it on every change and again on
 * every posting.
 */
export declare const accountMappings: import("drizzle-orm/pg-core").PgTableWithColumns<{
    name: "account_mappings";
    schema: undefined;
    columns: {
        createdAt: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "account_mappings";
            dataType: "date";
            columnType: "PgTimestamp";
            data: Date;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        updatedAt: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "account_mappings";
            dataType: "date";
            columnType: "PgTimestamp";
            data: Date;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        id: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "account_mappings";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: true;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        orgId: import("drizzle-orm/pg-core").PgColumn<{
            name: "org_id";
            tableName: "account_mappings";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        mappingKey: import("drizzle-orm/pg-core").PgColumn<{
            name: "mapping_key";
            tableName: "account_mappings";
            dataType: "string";
            columnType: "PgEnumColumn";
            data: "CASH" | "BANK" | "ACCOUNTS_RECEIVABLE" | "ACCOUNTS_PAYABLE" | "INVENTORY_ASSET" | "INVENTORY_IN_TRANSIT" | "INPUT_TAX" | "OUTPUT_TAX" | "SALES_REVENUE" | "OTHER_REVENUE" | "SALES_RETURNS" | "SALES_DISCOUNTS" | "COST_OF_GOODS_SOLD" | "INVENTORY_WRITE_OFF" | "INVENTORY_SHRINKAGE" | "OPENING_BALANCE_EQUITY" | "GOODS_RECEIVED_NOT_INVOICED" | "CUSTOMER_ADVANCES" | "SUPPLIER_ADVANCES" | "OWNERS_CAPITAL" | "OWNERS_DRAWINGS" | "RETAINED_EARNINGS" | "FIXED_ASSETS" | "ACCUMULATED_DEPRECIATION" | "DEPRECIATION_EXPENSE" | "SALARIES" | "RENT" | "UTILITIES" | "DELIVERY_EXPENSE" | "MARKETING" | "MAINTENANCE" | "BANK_FEES" | "GENERAL_EXPENSES" | "PREPAID_EXPENSES" | "LONG_TERM_LOANS" | "INVENTORY_VALUATION_ADJUSTMENT" | "PURCHASE_PRICE_VARIANCE";
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: ["CASH", "BANK", "ACCOUNTS_RECEIVABLE", "ACCOUNTS_PAYABLE", "INVENTORY_ASSET", "INVENTORY_IN_TRANSIT", "INPUT_TAX", "OUTPUT_TAX", "SALES_REVENUE", "OTHER_REVENUE", "SALES_RETURNS", "SALES_DISCOUNTS", "COST_OF_GOODS_SOLD", "INVENTORY_WRITE_OFF", "INVENTORY_SHRINKAGE", "OPENING_BALANCE_EQUITY", "GOODS_RECEIVED_NOT_INVOICED", "CUSTOMER_ADVANCES", "SUPPLIER_ADVANCES", "OWNERS_CAPITAL", "OWNERS_DRAWINGS", "RETAINED_EARNINGS", "FIXED_ASSETS", "ACCUMULATED_DEPRECIATION", "DEPRECIATION_EXPENSE", "SALARIES", "RENT", "UTILITIES", "DELIVERY_EXPENSE", "MARKETING", "MAINTENANCE", "BANK_FEES", "GENERAL_EXPENSES", "PREPAID_EXPENSES", "LONG_TERM_LOANS", "INVENTORY_VALUATION_ADJUSTMENT", "PURCHASE_PRICE_VARIANCE"];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        accountId: import("drizzle-orm/pg-core").PgColumn<{
            name: "account_id";
            tableName: "account_mappings";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
    };
    dialect: "pg";
}>;
export type AccountMapping = typeof accountMappings.$inferSelect;
export type NewAccountMapping = typeof accountMappings.$inferInsert;
//# sourceMappingURL=accounts.d.ts.map