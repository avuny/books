import { sql } from "drizzle-orm"
import {
    check,
    date,
    foreignKey,
    index,
    pgTable,
    text,
    unique,
    uuid,
} from "drizzle-orm/pg-core"
import {
    OPPORTUNITY_LOST_REASON_MAX_LENGTH,
    OPPORTUNITY_STAGES,
    OPPORTUNITY_TITLE_MAX_LENGTH,
    OPPORTUNITY_TITLE_MIN_LENGTH,
} from "@avuny/contracts/opportunity"
import {
    currency,
    lengthBetween,
    money,
    pk,
    softDelete,
    timestamps,
    timestamptz,
} from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"
import { users } from "../user/users.js"
import { crmLeads } from "./crm-leads.js"

const stageList = sql.raw(
    OPPORTUNITY_STAGES.map((s) => `'${s}'`).join(", ")
)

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
export const crmOpportunities = pgTable(
    "crm_opportunities",
    {
        id: pk(),
        orgId: orgRef(),
        leadId: uuid("lead_id").notNull(),
        partyId: uuid("party_id"),
        ownerId: uuid("owner_id")
            .notNull()
            .references(() => users.id, { onDelete: "restrict" }),
        title: text("title").notNull(),
        amountMinor: money("amount_minor").default(0),
        currencyCode: currency("currency_code"),
        stage: text("stage").notNull().default("PROSPECTING"),
        expectedCloseDate: date("expected_close_date", { mode: "string" }),
        lostReason: text("lost_reason"),
        wonAt: timestamptz("won_at"),
        lostAt: timestamptz("lost_at"),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        // Composite FK target for CRM children (activities): the
        // activity table references (org_id, id) — without this unique
        // Postgres rejects the FK (42830). Added in ACT-P1 (issue #238);
        // the lead table has had its equivalent since LP1.
        unique("ux_crm_opportunity_org_id").on(t.orgId, t.id),
        foreignKey({
            name: "fk_crm_opportunity_lead",
            columns: [t.orgId, t.leadId],
            foreignColumns: [crmLeads.orgId, crmLeads.id],
        }).onDelete("restrict"),
        index("ix_crm_opportunity_org_stage").on(t.orgId, t.stage),
        index("ix_crm_opportunity_org_lead").on(t.orgId, t.leadId),
        index("ix_crm_opportunity_org_close").on(
            t.orgId,
            t.expectedCloseDate
        ),
        check(
            "ck_crm_opportunity_stage",
            sql`${t.stage} IN (${stageList})`
        ),
        check(
            "ck_crm_opportunity_amount_non_negative",
            sql`${t.amountMinor} >= 0`
        ),
        check(
            "ck_crm_opportunity_title_len",
            lengthBetween(
                t.title,
                OPPORTUNITY_TITLE_MIN_LENGTH,
                OPPORTUNITY_TITLE_MAX_LENGTH
            )
        ),
        check(
            "ck_crm_opportunity_lost_reason_len",
            lengthBetween(t.lostReason, 1, OPPORTUNITY_LOST_REASON_MAX_LENGTH)
        ),
    ]
)
export type CrmOpportunity = typeof crmOpportunities.$inferSelect
export type NewCrmOpportunity = typeof crmOpportunities.$inferInsert
