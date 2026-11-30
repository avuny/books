export declare const crmLeadsRelations: import("drizzle-orm").Relations<"crm_leads", {}>;
export declare const crmOpportunitiesRelations: import("drizzle-orm").Relations<"crm_opportunities", {
    lead: import("drizzle-orm").One<"crm_leads", true>;
}>;
//# sourceMappingURL=relations.d.ts.map