import { relations } from "drizzle-orm"
import { crmLeads } from "./crm-leads.js"
import { crmOpportunities } from "./crm-opportunities.js"

// crm_leads has no child relations in v1: opportunities and activities are
// owned by the companion splits (deal, activity) and reference the lead
// through their own tables. converted_party_id is a soft reference (no FK),
// so there is intentionally no relation to parties here.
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
