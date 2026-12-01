import { relations } from "drizzle-orm"
import { crmActivities } from "./crm-activities.js"
import { crmCampaignRecipients, crmCampaigns } from "./crm-campaigns.js"
import { crmLeads } from "./crm-leads.js"
import { crmOpportunities } from "./crm-opportunities.js"

// crm_leads has no child relations in v1: opportunities and activities are
// owned by the companion splits (deal, activity) and reference the lead
// through their own tables. converted_party_id and campaign_id are soft
// references (no FK), so there is intentionally no relation to parties or
// campaigns here.
export const crmLeadsRelations = relations(crmLeads, () => ({}))

// crm_opportunities references its lead through the composite FK
// (org_id, lead_id) -> crm_leads (org_id, id). party_id is a soft
// reference (no FK), so there is intentionally no relation to parties here.
export const crmOpportunitiesRelations = relations(
    crmOpportunities,
    ({ one }) => ({
        lead: one(crmLeads, {
            fields: [crmOpportunities.orgId, crmOpportunities.leadId],
            references: [crmLeads.orgId, crmLeads.id],
        }),
    })
)

// crm_activities references exactly one parent (lead XOR opportunity)
// through composite FKs (org_id, parent_id) -> (org_id, id), and its
// follow-up through the composite self-FK (org_id,
// follow_up_activity_id) -> (org_id, id). assignee_id / created_by are
// plain references to the global users table, so there is intentionally
// no relation to users here.
export const crmActivitiesRelations = relations(
    crmActivities,
    ({ one }) => ({
        lead: one(crmLeads, {
            fields: [crmActivities.orgId, crmActivities.leadId],
            references: [crmLeads.orgId, crmLeads.id],
        }),
        opportunity: one(crmOpportunities, {
            fields: [crmActivities.orgId, crmActivities.opportunityId],
            references: [crmOpportunities.orgId, crmOpportunities.id],
        }),
        followUp: one(crmActivities, {
            fields: [crmActivities.orgId, crmActivities.followUpActivityId],
            references: [crmActivities.orgId, crmActivities.id],
        }),
    })
)

// crm_campaigns owns its recipients through the composite FK
// (org_id, campaign_id) -> crm_campaigns (org_id, id). lead_id /
// party_id on the recipient are soft references (no FK), so there is
// intentionally no relation to leads or parties here.
export const crmCampaignsRelations = relations(
    crmCampaigns,
    ({ many }) => ({
        recipients: many(crmCampaignRecipients),
    })
)

export const crmCampaignRecipientsRelations = relations(
    crmCampaignRecipients,
    ({ one }) => ({
        campaign: one(crmCampaigns, {
            fields: [
                crmCampaignRecipients.orgId,
                crmCampaignRecipients.campaignId,
            ],
            references: [crmCampaigns.orgId, crmCampaigns.id],
        }),
    })
)
