import type { CrmLead } from "@avuny/db"
import type {
  LeadDto,
  LeadListItemDto,
  LeadSource,
  LeadStatus,
} from "@avuny/contracts/lead"

export function toLeadDto(row: CrmLead): LeadDto {
  return {
    id: row.id,
    orgId: row.orgId,
    ownerId: row.ownerId,
    companyName: row.companyName,
    contactName: row.contactName,
    email: row.email,
    phone: row.phone,
    // DB stores status/source as text + CHECKs built from the contracts
    // constants (SPEC §5.2), so the row type is string; the CHECKs are
    // the guarantee that the values are valid LeadStatus/LeadSource.
    source: row.source as LeadSource | null,
    status: row.status as LeadStatus,
    disqualifiedReason: row.disqualifiedReason,
    convertedPartyId: row.convertedPartyId,
    campaignId: row.campaignId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  }
}

/** List rows are lighter than the detail DTO (no disqualify reason). */
export function toLeadListItemDto(row: CrmLead): LeadListItemDto {
  const { disqualifiedReason: _omitted, ...dto } = toLeadDto(row)
  return dto
}
