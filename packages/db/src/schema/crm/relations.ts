import { relations } from "drizzle-orm"
import { crmLeads } from "./crm-leads.js"

// crm_leads has no child relations in v1: opportunities and activities are
// owned by the companion splits (deal, activity) and reference the lead
// through their own tables. converted_party_id is a soft reference (no FK),
// so there is intentionally no relation to parties here.
export const crmLeadsRelations = relations(crmLeads, () => ({}))
