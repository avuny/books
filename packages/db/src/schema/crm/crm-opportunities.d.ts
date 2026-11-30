/**
 * CRM_OPPORTUNITIES: a potential sale attached to exactly one Lead.
 *
 * Flow: Created from the Deals page (or API) with a single owner and an
 * initial stage PROSPECTING; moves PROSPECTING -> QUALIFICATION ->
 * PROPOSAL -> NEGOTIATION -> WON / LOST (LOST reopens to NEGOTIATION).
 * A win is a CRM state change only: it creates no Sales document, invoice
 * or journal (D-CRM-5 interim). Never hard-deleted in normal flows (soft
 * delete); delete is rejected for a WON deal at the service layer.
 *
 * Integrity:
 *  - (org_id, lead_id) is a composite FK into crm_leads (org_id, id), so a
 *    Deal can never reference another organization's Lead.
 *  - party_id is a SOFT reference: a plain uuid with NO foreign key into
 *    Party tables. Party is owned by the Party module; a DB FK would couple
 *    the modules at the schema level and let CRM reads bypass the Party
 *    service. It is set at Lead conversion and required before a win. A
 *    missing Party is a service-layer error (CRM_PARTY_NOT_FOUND /
 *    CRM_PARTY_ROLE_NOT_ACTIVE), never a DB failure.
 *  - owner_id references the global users table (restrict); membership in
 *    the organization is enforced by the service, not by this FK.
 *  - stage is text + CHECK built from the contracts constants (SPEC §5.2),
 *    not a pgEnum. Amount is bigint minor units + currency_code (DEAL-R3).
 *  - Indexes cover the list filters: (org_id, stage), (org_id, lead_id),
 *    (org_id, expected_close_date).
 *
 * Not expressible here:
 *  - lead_id is immutable after creation (DEAL-R2); the service rejects a
 *    lead_id change. The FK does not enforce immutability.
 *  - The allowed stage transitions, the win/lose guards (DEAL-R5: win only
 *    from NEGOTIATION with party_id set; lose only from NEGOTIATION with a
 *    reason) and the no-stage-on-generic-update rule (DEAL-R6) are
 *    service-enforced.
 *  - Disabling the CRM module never sets deleted_at (DEAL-R7).
 *  - No probability field, no quotation fields (D-CRM-10 interim).
 *  - crm_pipeline_stages is NOT defined here: until D-CRM-1 is approved
 *    that table MUST NOT be created, seeded, or referenced.
 */
export declare const crmOpportunities: import("drizzle-orm/pg-core").PgTableWithColumns<{
    name: "crm_opportunities";
    schema: undefined;
    columns: {
        deletedAt: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "crm_opportunities";
            dataType: "date";
            columnType: "PgTimestamp";
            data: Date;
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
        createdAt: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "crm_opportunities";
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
            tableName: "crm_opportunities";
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
            tableName: "crm_opportunities";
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
            tableName: "crm_opportunities";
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
        leadId: import("drizzle-orm/pg-core").PgColumn<{
            name: "lead_id";
            tableName: "crm_opportunities";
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
        partyId: import("drizzle-orm/pg-core").PgColumn<{
            name: "party_id";
            tableName: "crm_opportunities";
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
        ownerId: import("drizzle-orm/pg-core").PgColumn<{
            name: "owner_id";
            tableName: "crm_opportunities";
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
        title: import("drizzle-orm/pg-core").PgColumn<{
            name: "title";
            tableName: "crm_opportunities";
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
        amountMinor: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "crm_opportunities";
            dataType: "number";
            columnType: "PgBigInt53";
            data: number;
            driverParam: string | number;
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
        currencyCode: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "crm_opportunities";
            dataType: "string";
            columnType: "PgChar";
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
        }, {}, {
            length: 3;
        }>;
        stage: import("drizzle-orm/pg-core").PgColumn<{
            name: "stage";
            tableName: "crm_opportunities";
            dataType: "string";
            columnType: "PgText";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: [string, ...string[]];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        expectedCloseDate: import("drizzle-orm/pg-core").PgColumn<{
            name: "expected_close_date";
            tableName: "crm_opportunities";
            dataType: "string";
            columnType: "PgDateString";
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
        lostReason: import("drizzle-orm/pg-core").PgColumn<{
            name: "lost_reason";
            tableName: "crm_opportunities";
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
        wonAt: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "crm_opportunities";
            dataType: "date";
            columnType: "PgTimestamp";
            data: Date;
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
        lostAt: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "crm_opportunities";
            dataType: "date";
            columnType: "PgTimestamp";
            data: Date;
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
    };
    dialect: "pg";
}>;
export type CrmOpportunity = typeof crmOpportunities.$inferSelect;
export type NewCrmOpportunity = typeof crmOpportunities.$inferInsert;
//# sourceMappingURL=crm-opportunities.d.ts.map