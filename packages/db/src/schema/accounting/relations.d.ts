export declare const accountsRelations: import("drizzle-orm").Relations<"accounts", {
    organization: import("drizzle-orm").One<"organizations", true>;
    parent: import("drizzle-orm").One<"accounts", false>;
    children: import("drizzle-orm").Many<"accounts">;
    mappings: import("drizzle-orm").Many<"account_mappings">;
    journalLines: import("drizzle-orm").Many<"journal_entry_lines">;
}>;
export declare const accountMappingsRelations: import("drizzle-orm").Relations<"account_mappings", {
    organization: import("drizzle-orm").One<"organizations", true>;
    account: import("drizzle-orm").One<"accounts", true>;
}>;
export declare const journalEntriesRelations: import("drizzle-orm").Relations<"journal_entries", {
    organization: import("drizzle-orm").One<"organizations", true>;
    reversalOf: import("drizzle-orm").One<"journal_entries", false>;
    reversedBy: import("drizzle-orm").Many<"journal_entries">;
    lines: import("drizzle-orm").Many<"journal_entry_lines">;
}>;
export declare const journalEntryLinesRelations: import("drizzle-orm").Relations<"journal_entry_lines", {
    entry: import("drizzle-orm").One<"journal_entries", true>;
    account: import("drizzle-orm").One<"accounts", true>;
}>;
export declare const accountingPeriodsRelations: import("drizzle-orm").Relations<"accounting_periods", {
    organization: import("drizzle-orm").One<"organizations", true>;
}>;
//# sourceMappingURL=relations.d.ts.map