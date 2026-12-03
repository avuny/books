import type { CampaignStatus } from "../types.js"

/** Which lifecycle actions the UI may offer for a campaign in this status. */
export interface AllowedCampaignActions {
  canActivate: boolean
  canComplete: boolean
  canCancel: boolean
}

/**
 * Pure mirror of the server lifecycle (`campaign.rules.ts`):
 * DRAFT → ACTIVE / CANCELLED, ACTIVE → COMPLETED / CANCELLED, terminal
 * states have no moves and there is no reopen. The server still enforces
 * every transition; this only decides what the UI offers.
 */
export function allowedCampaignActions(
  status: CampaignStatus
): AllowedCampaignActions {
  return {
    canActivate: status === "DRAFT",
    canComplete: status === "ACTIVE",
    canCancel: status === "DRAFT" || status === "ACTIVE",
  }
}

/** A campaign takes new recipients / attribution only while DRAFT or ACTIVE. */
export function isCampaignAttributable(status: CampaignStatus): boolean {
  return status === "DRAFT" || status === "ACTIVE"
}
