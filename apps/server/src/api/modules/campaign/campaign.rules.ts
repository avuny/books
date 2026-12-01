import type {
  CampaignChannel,
  CampaignStatus,
} from "@avuny/contracts/campaign"

/**
 * Allowed status transitions (SPEC §3.1). COMPLETED and CANCELLED are
 * terminal; there is no reopen. DRAFT → ACTIVE, ACTIVE → COMPLETED,
 * DRAFT / ACTIVE → CANCELLED.
 */
const ALLOWED_TRANSITIONS: Readonly<
  Record<CampaignStatus, readonly CampaignStatus[]>
> = {
  DRAFT: ["ACTIVE", "CANCELLED"],
  ACTIVE: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
}

export function canTransitionCampaign(
  from: CampaignStatus,
  to: CampaignStatus
): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to)
}

/**
 * CAM-R2 — a Lead may be attributed to a campaign only while it is DRAFT
 * or ACTIVE. Attributing to a COMPLETED or CANCELLED campaign is rejected.
 */
export function isAttributableStatus(status: CampaignStatus): boolean {
  return status === "DRAFT" || status === "ACTIVE"
}

/**
 * CAM-R5 — status changes only through the lifecycle methods. A generic
 * update MUST NOT accept a status field; `UpdateCampaignSchema` is not
 * `.strict()` so Zod strips the key, and the service must inspect the raw
 * body. Returns true when the raw patch carries a status field.
 */
export function patchHasStatus(raw: unknown): boolean {
  return (
    typeof raw === "object" &&
    raw !== null &&
    "status" in raw &&
    (raw as Record<string, unknown>)["status"] !== undefined
  )
}

/**
 * CAM-R8 — cost and currency travel together: both present or both
 * absent. The schema shape already rejects a negative cost (generic 422);
 * this is the service-level pairing check for direct callers, evaluated
 * against the merged (existing + patch) values on update.
 */
export function hasValidCostPair(
  costMinor: string | number | null | undefined,
  currencyCode: string | null | undefined
): boolean {
  const hasCost = costMinor !== null && costMinor !== undefined
  const hasCurrency =
    currencyCode !== null &&
    currencyCode !== undefined &&
    currencyCode !== ""
  return hasCost === hasCurrency
}

/**
 * CAM-R3 — an enrolment carries exactly one addressee: a lead XOR a
 * converted party. The service rejects neither/both with
 * CRM_CAMPAIGN_RECIPIENT_REQUIRED.
 */
export function hasExactlyOneAddressee(input: {
  leadId?: string | null
  partyId?: string | null
}): boolean {
  const hasLead = input.leadId !== undefined && input.leadId !== null
  const hasParty = input.partyId !== undefined && input.partyId !== null
  return hasLead !== hasParty
}

// ── exported rules object (Party pattern) ──────────────────────────────────

export const campaignRules = {
  canTransitionCampaign,
  isAttributableStatus,
  patchHasStatus,
  hasValidCostPair,
  hasExactlyOneAddressee,
}

export type CampaignRules = typeof campaignRules

export type { CampaignChannel, CampaignStatus }
