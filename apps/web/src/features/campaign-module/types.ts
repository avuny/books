import type {
  AddRecipientInput,
  CampaignChannel,
  CampaignDto,
  CampaignListItemDto,
  CampaignOffsetListResponse,
  CampaignRecipientDto,
  CampaignRecipientOffsetListResponse,
  CampaignReport,
  CampaignRevenueRow,
  CampaignStatus,
  CreateCampaignInput,
  UpdateCampaignInput,
} from "@avuny/contracts/campaign"
import { CAMPAIGN_CHANNELS, CAMPAIGN_STATUSES } from "@avuny/contracts/campaign"

export type {
  AddRecipientInput,
  CampaignChannel,
  CampaignDto,
  CampaignListItemDto,
  CampaignOffsetListResponse,
  CampaignRecipientDto,
  CampaignRecipientOffsetListResponse,
  CampaignReport,
  CampaignRevenueRow,
  CampaignStatus,
  CreateCampaignInput,
  UpdateCampaignInput,
}
export { CAMPAIGN_CHANNELS, CAMPAIGN_STATUSES }

// UI-only types live here, never in the contracts.

/** List tab scope: every campaign, or one status. */
export type CampaignScope = "all" | CampaignStatus

/** What the signed-in user may do with campaigns; used ONLY to show/hide UI. */
export interface CampaignAbilities {
  canCreate: boolean
  canRead: boolean
  canUpdate: boolean
  canDelete: boolean
}
