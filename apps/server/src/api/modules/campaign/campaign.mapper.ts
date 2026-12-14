import type {
  CrmCampaign,
  CrmCampaignRecipient,
} from "@avuny/db"
import type {
  CampaignChannel,
  CampaignDto,
  CampaignListItemDto,
  CampaignRecipientDto,
  CampaignStatus,
} from "@avuny/contracts/campaign"
import type { CampaignAggregateRow } from "./campaign.repository.js"

/** DB stores cost as bigint (mode "number"); the wire format is a digit string (CAM-R8). */
const costToWire = (costMinor: number | null): string | null =>
  costMinor === null ? null : String(costMinor)

export function toCampaignDto(row: CampaignAggregateRow): CampaignDto {
  return {
    id: row.id,
    orgId: row.orgId,
    name: row.name,
    // DB stores status/channel as text + CHECKs built from the contracts
    // constants (SPEC §5.4), so the row type is string; the CHECKs are
    // the guarantee that the values are valid CampaignStatus/Channel.
    channel: row.channel as CampaignChannel,
    status: row.status as CampaignStatus,
    startDate: row.startDate,
    endDate: row.endDate,
    costMinor: costToWire(row.costMinor),
    currencyCode: row.currencyCode,
    ownerId: row.ownerId,
    recipientCount: row.recipientCount,
    attributedLeadCount: row.attributedLeadCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  }
}

/** List rows carry the same fields as the detail DTO (counts included). */
export function toCampaignListItemDto(
  row: CampaignAggregateRow
): CampaignListItemDto {
  return toCampaignDto(row)
}

export function toCampaignRecipientDto(
  row: CrmCampaignRecipient & { leadDisplayName: string | null },
  partyDisplayName: string | null
): CampaignRecipientDto {
  const isLead = row.leadId !== null
  return {
    id: row.id,
    orgId: row.orgId,
    campaignId: row.campaignId,
    leadId: row.leadId,
    partyId: row.partyId,
    addresseeKind: isLead ? "lead" : "party",
    addresseeName: isLead ? row.leadDisplayName : partyDisplayName,
    createdAt: row.createdAt.toISOString(),
  }
}

export type { CrmCampaign, CrmCampaignRecipient }
