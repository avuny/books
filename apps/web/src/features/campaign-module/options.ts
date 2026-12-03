/**
 * Sanctioned cross-feature entry point.
 * Modules needing a Campaign picker import useCampaignOptions from here:
 * `import { useCampaignOptions } from "@/features/campaign-module/options"`
 * The picker only offers DRAFT / ACTIVE campaigns (CAM-R2).
 */
export { useCampaignOptions } from "./campaign-api.js"
