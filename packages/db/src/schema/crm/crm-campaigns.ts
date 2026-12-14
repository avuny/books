import { sql } from "drizzle-orm"
import {
    bigint,
    char,
    check,
    date,
    foreignKey,
    index,
    pgTable,
    text,
    unique,
    uniqueIndex,
    uuid,
} from "drizzle-orm/pg-core"
import {
    CAMPAIGN_CHANNELS,
    CAMPAIGN_NAME_MAX_LENGTH,
    CAMPAIGN_STATUSES,
} from "@avuny/contracts/campaign"
import { lengthBetween, pk, softDelete, timestamps, timestamptz } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"
import { users } from "../user/users.js"

const statusList = sql.raw(
    CAMPAIGN_STATUSES.map((s) => `'${s}'`).join(", ")
)
const channelList = sql.raw(
    CAMPAIGN_CHANNELS.map((s) => `'${s}'`).join(", ")
)

/**
 * CRM_CAMPAIGNS: a named marketing effort with a channel, a window, a cost
 * and a status. Attribution + reporting only (SPEC §1): v1 sends nothing.
 *
 * Flow: Created in DRAFT; activate moves it to ACTIVE; complete moves it
 * to COMPLETED; cancel moves it from DRAFT / ACTIVE to CANCELLED. COMPLETED
 * and CANCELLED are terminal. Status changes only through the lifecycle
 * methods — a generic PATCH supplying a status is rejected (CAM-R5).
 * Leads are attributed to a campaign at creation only, first-touch
 * (CAM-R2), while it is DRAFT or ACTIVE.
 *
 * Integrity:
 *  - ux_crm_campaign_org_id (org_id, id) is the composite FK target for
 *    crm_campaign_recipients.
 *  - status / channel are text + CHECKs built from the contracts
 *    constants (SPEC §5.4), not pgEnums.
 *  - cost is bigint minor units + currency_code (CAM-R8); the pair travels
 *    together (ck_crm_campaign_cost_currency) and cost is >= 0 when
 *    present (ck_crm_campaign_cost_non_negative). NULL cost = unknown cost.
 *  - end_date >= start_date when both are set (ck_crm_campaign_dates).
 *  - owner_id references the global users table (restrict); membership in
 *    the organization is enforced by the service, not by this FK.
 *  - Indexes cover the list filters: (org_id, status), (org_id, created_at).
 *
 * Not expressible here:
 *  - The allowed status transitions and the no-status-on-generic-update
 *    rule (CAM-R5) are service-enforced.
 *  - Attribution rules (CAM-R2: first-touch, DRAFT/ACTIVE only) are
 *    service-enforced in the lead service; campaign_id on crm_leads is a
 *    soft reference with no DB FK.
 *  - Disabling the CRM module never sets deleted_at (CAM-R6).
 *  - No send / tracking / segment / suppression table exists in v1
 *    (CAM-R4).
 */
export const crmCampaigns = pgTable(
    "crm_campaigns",
    {
        id: pk(),
        orgId: orgRef(),
        name: text("name").notNull(),
        channel: text("channel").notNull(),
        status: text("status").notNull().default("DRAFT"),
        startDate: date("start_date", { mode: "string" }),
        endDate: date("end_date", { mode: "string" }),
        costMinor: bigint("cost_minor", { mode: "number" }),
        currencyCode: char("currency_code", { length: 3 }),
        ownerId: uuid("owner_id")
            .notNull()
            .references(() => users.id, { onDelete: "restrict" }),
        ...timestamps(),
        ...softDelete(),
    },
    (t) => [
        unique("ux_crm_campaign_org_id").on(t.orgId, t.id),
        index("ix_crm_campaign_org_status").on(t.orgId, t.status),
        index("ix_crm_campaign_org_created").on(t.orgId, t.createdAt),
        check(
            "ck_crm_campaign_status",
            sql`${t.status} IN (${statusList})`
        ),
        check(
            "ck_crm_campaign_channel",
            sql`${t.channel} IN (${channelList})`
        ),
        check(
            "ck_crm_campaign_name_len",
            lengthBetween(t.name, 1, CAMPAIGN_NAME_MAX_LENGTH)
        ),
        check(
            "ck_crm_campaign_dates",
            sql`${t.endDate} IS NULL OR ${t.startDate} IS NULL OR ${t.endDate} >= ${t.startDate}`
        ),
        check(
            "ck_crm_campaign_cost_currency",
            sql`(${t.costMinor} IS NULL AND ${t.currencyCode} IS NULL) OR (${t.costMinor} IS NOT NULL AND ${t.currencyCode} IS NOT NULL)`
        ),
        check(
            "ck_crm_campaign_cost_non_negative",
            sql`${t.costMinor} IS NULL OR ${t.costMinor} >= 0`
        ),
    ]
)
export type CrmCampaign = typeof crmCampaigns.$inferSelect
export type NewCrmCampaign = typeof crmCampaigns.$inferInsert

/**
 * CRM_CAMPAIGN_RECIPIENTS: one addressee of one campaign — a Lead OR a
 * converted Party, never both, never neither (CAM-R3). A static snapshot:
 * recorded once at enrolment, never re-resolved. No status of its own;
 * removal is a hard delete of the recipient row only (SPEC §3.2).
 *
 * Integrity:
 *  - (org_id, campaign_id) is a composite FK into crm_campaigns
 *    (org_id, id), so a recipient can never belong to another
 *    organization's campaign. onDelete restrict: a soft-deleted campaign
 *    keeps its recipients (SPEC §8: deleting a campaign MUST NOT delete
 *    its recipient rows).
 *  - Exactly one addressee per row (ck_crm_campaign_recipient_one_addressee).
 *  - lead_id / party_id are SOFT references: plain uuids with NO foreign
 *    keys into crm_leads or Party tables. The addressee MUST be a Lead or
 *    a converted Party (active CUSTOMER role, resolved via the Party
 *    service) at enrolment — service-enforced (CAM-R3).
 *  - The same addressee cannot be enrolled twice in one campaign
 *    (partial unique indexes ux_crm_campaign_recipient_campaign_lead /
 *    _party; NULLs are distinct, so one index per addressee kind).
 *  - No updated_at / deleted_at: a recipient row exists or it does not.
 */
export const crmCampaignRecipients = pgTable(
    "crm_campaign_recipients",
    {
        id: pk(),
        orgId: orgRef(),
        campaignId: uuid("campaign_id").notNull(),
        leadId: uuid("lead_id"),
        partyId: uuid("party_id"),
        createdAt: timestamptz("created_at").notNull().defaultNow(),
    },
    (t) => [
        foreignKey({
            columns: [t.orgId, t.campaignId],
            foreignColumns: [crmCampaigns.orgId, crmCampaigns.id],
            name: "fk_crm_campaign_recipient_org_campaign",
        }).onDelete("restrict"),
        index("ix_crm_campaign_recipient_org_campaign").on(
            t.orgId,
            t.campaignId
        ),
        index("ix_crm_campaign_recipient_org_lead").on(t.orgId, t.leadId),
        index("ix_crm_campaign_recipient_org_party").on(t.orgId, t.partyId),
        uniqueIndex("ux_crm_campaign_recipient_campaign_lead")
            .on(t.campaignId, t.leadId)
            .where(sql`${t.leadId} IS NOT NULL`),
        uniqueIndex("ux_crm_campaign_recipient_campaign_party")
            .on(t.campaignId, t.partyId)
            .where(sql`${t.partyId} IS NOT NULL`),
        check(
            "ck_crm_campaign_recipient_one_addressee",
            sql`(${t.leadId} IS NOT NULL AND ${t.partyId} IS NULL) OR (${t.leadId} IS NULL AND ${t.partyId} IS NOT NULL)`
        ),
    ]
)
export type CrmCampaignRecipient = typeof crmCampaignRecipients.$inferSelect
export type NewCrmCampaignRecipient =
    typeof crmCampaignRecipients.$inferInsert
