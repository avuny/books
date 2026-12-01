import { sql } from "drizzle-orm"
import { check, index, pgTable, text, unique, uuid } from "drizzle-orm/pg-core"
import {
    LEAD_COMPANY_NAME_MAX_LENGTH,
    LEAD_CONTACT_NAME_MAX_LENGTH,
    LEAD_DISQUALIFIED_REASON_MAX_LENGTH,
    LEAD_EMAIL_MAX_LENGTH,
    LEAD_PHONE_MAX_LENGTH,
    LEAD_SOURCES,
    LEAD_STATUSES,
} from "@avuny/contracts/lead"
import { lengthBetween, pk, softDelete, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"
import { users } from "../user/users.js"

const statusList = sql.raw(
    LEAD_STATUSES.map((s) => `'${s}'`).join(", ")
)
const sourceList = sql.raw(
    LEAD_SOURCES.map((s) => `'${s}'`).join(", ")
)

/**
 * CRM_LEADS: a prospect that is not yet a customer.
 *
 * Flow: Created from the Leads page (or API) with a single owner; moves
 * NEW -> CONTACTED -> QUALIFIED -> CONVERTED, or to DISQUALIFIED with a
 * reason (reopen returns it to NEW). Conversion creates a Party with a
 * CUSTOMER role through the Party service and stores the returned id in
 * converted_party_id. Never hard-deleted in normal flows (soft delete).
 *
 * Integrity:
 *  - ux_crm_lead_org_id (org_id, id) is the composite FK target for future
 *    CRM children (opportunities, activities).
 *  - campaign_id is a SOFT reference to crm_campaigns.id: a plain uuid
 *    with NO foreign key (campaign SPEC §5.3, CAM-R2). Set only at lead
 *    creation, first-touch, never overwritten; the service rejects any
 *    later write. Indexed (org_id, campaign_id) for campaign reporting.
 *  - status / source are text + CHECKs built from the contracts constants
 *    (SPEC §5.2), not pgEnums.
 *  - converted_party_id is a SOFT reference: a plain uuid with NO foreign
 *    key into Party tables. Party is owned by the Party module; a DB FK
 *    would couple the modules at the schema level and let CRM reads bypass
 *    the Party service. A missing Party is a service-layer error
 *    (CRM_PARTY_NOT_FOUND / CRM_PARTY_ROLE_NOT_ACTIVE), never a DB failure.
 *  - owner_id references the global users table (restrict); membership in
 *    the organization is enforced by the service, not by this FK.
 *  - Indexes cover the list filters: (org_id, status), (org_id, owner_id),
 *    (org_id, created_at).
 *
 * Not expressible here:
 *  - The allowed status transitions and the qualification bar (LEAD-R4:
 *    name + email or phone) are service-enforced (LEAD-R7: no status field
 *    on a generic update).
 *  - Disqualify requires a reason (LEAD-R6); reopen clears it.
 *  - delete:lead is rejected when the Lead has Opportunities (deal split).
 *  - Disabling the CRM module never sets deleted_at (LEAD-R9).
 *  - Lead creation creates no Party (LEAD-R2).
 */
export const crmLeads = pgTable(
    "crm_leads",
    {
        id: pk(),
        orgId: orgRef(),
        ownerId: uuid("owner_id")
            .notNull()
            .references(() => users.id, { onDelete: "restrict" }),
        companyName: text("company_name"),
        contactName: text("contact_name").notNull(),
        email: text("email"),
        phone: text("phone"),
        source: text("source"),
        status: text("status").notNull().default("NEW"),
        disqualifiedReason: text("disqualified_reason"),
        convertedPartyId: uuid("converted_party_id"),
        campaignId: uuid("campaign_id"),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_crm_lead_org_id").on(t.orgId, t.id),
        index("ix_crm_lead_org_status").on(t.orgId, t.status),
        index("ix_crm_lead_org_owner").on(t.orgId, t.ownerId),
        index("ix_crm_lead_org_created").on(t.orgId, t.createdAt),
        index("ix_crm_lead_org_campaign").on(t.orgId, t.campaignId),
        check(
            "ck_crm_lead_status",
            sql`${t.status} IN (${statusList})`
        ),
        check(
            "ck_crm_lead_source",
            sql`${t.source} IS NULL OR ${t.source} IN (${sourceList})`
        ),
        check(
            "ck_crm_lead_company_name_len",
            lengthBetween(t.companyName, 1, LEAD_COMPANY_NAME_MAX_LENGTH)
        ),
        check(
            "ck_crm_lead_contact_name_len",
            lengthBetween(t.contactName, 1, LEAD_CONTACT_NAME_MAX_LENGTH)
        ),
        check(
            "ck_crm_lead_email_len",
            lengthBetween(t.email, 1, LEAD_EMAIL_MAX_LENGTH)
        ),
        check(
            "ck_crm_lead_phone_len",
            lengthBetween(t.phone, 1, LEAD_PHONE_MAX_LENGTH)
        ),
        check(
            "ck_crm_lead_disqualified_reason_len",
            lengthBetween(
                t.disqualifiedReason,
                1,
                LEAD_DISQUALIFIED_REASON_MAX_LENGTH
            )
        ),
    ]
)
export type CrmLead = typeof crmLeads.$inferSelect
export type NewCrmLead = typeof crmLeads.$inferInsert
