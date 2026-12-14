import type {
  CreateLeadInput,
  DeleteLeadResponse,
  DisqualifyLeadInput,
  LeadDto,
  LeadListItemDto,
  LeadOffsetListResponse,
  LeadOptionDto,
  LeadSource,
  LeadStatus,
  UpdateLeadInput,
} from "@avuny/contracts/lead"
import {
  LEAD_SOURCES,
  LEAD_STATUSES,
} from "@avuny/contracts/lead"

export type {
  CreateLeadInput,
  DeleteLeadResponse,
  DisqualifyLeadInput,
  LeadDto,
  LeadListItemDto,
  LeadOffsetListResponse,
  LeadOptionDto,
  LeadSource,
  LeadStatus,
  UpdateLeadInput,
}
export { LEAD_SOURCES, LEAD_STATUSES }

// UI-only types live here, never in the contracts.

/** List tab scope: every lead, or one status. */
export type LeadScope = "all" | LeadStatus

/** What the signed-in user may do with leads; used ONLY to show/hide UI. */
export interface LeadAbilities {
  canCreate: boolean
  canRead: boolean
  canUpdate: boolean
  canDelete: boolean
  canQualify: boolean
  canConvert: boolean
}
