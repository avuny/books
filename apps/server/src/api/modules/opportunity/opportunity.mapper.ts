import type { CrmOpportunity } from "@avuny/db"
import type {
  OpportunityDto,
  OpportunityListItemDto,
  OpportunityStage,
} from "@avuny/contracts/opportunity"

export function toOpportunityDto(row: CrmOpportunity): OpportunityDto {
  return {
    id: row.id,
    orgId: row.orgId,
    leadId: row.leadId,
    partyId: row.partyId,
    ownerId: row.ownerId,
    title: row.title,
    // DB stores amount_minor as bigint in number mode; the wire form is
    // a digit string (accounting/sales-order precedent).
    amountMinor: String(row.amountMinor),
    currencyCode: row.currencyCode,
    // DB stores stage as text + CHECKs built from the contracts
    // constants (SPEC §5.2), so the row type is string; the CHECKs are
    // the guarantee that the values are valid OpportunityStage.
    stage: row.stage as OpportunityStage,
    expectedCloseDate: row.expectedCloseDate,
    lostReason: row.lostReason,
    wonAt: row.wonAt ? row.wonAt.toISOString() : null,
    lostAt: row.lostAt ? row.lostAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  }
}

/** List rows are lighter than the detail DTO (no lost reason). */
export function toOpportunityListItemDto(
  row: CrmOpportunity
): OpportunityListItemDto {
  const { lostReason: _omitted, ...dto } = toOpportunityDto(row)
  return dto
}
