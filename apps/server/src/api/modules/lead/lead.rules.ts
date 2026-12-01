import { LeadErrorCode } from "@avuny/contracts/lead"
import type { LeadStatus } from "@avuny/contracts/lead"

/** A lead row reduced to the fields the qualification bar reads. */
export type QualifiableLead = {
  contactName: string | null
  email: string | null
  phone: string | null
}

/**
 * LEAD-R4 — a Lead MAY move to QUALIFIED only when it has a contact name
 * and at least one contact channel (email or phone).
 */
export function canQualify(lead: QualifiableLead): boolean {
  const hasName =
    lead.contactName !== null && lead.contactName.trim().length > 0
  const hasChannel =
    (lead.email !== null && lead.email.trim().length > 0) ||
    (lead.phone !== null && lead.phone.trim().length > 0)
  return hasName && hasChannel
}

/**
 * Allowed status transitions (SPEC §3.1). `CONVERTED` is terminal;
 * `CONTACTED` is reached by an outreach Activity or a manual mark — there
 * is no lifecycle method for it in v1, so no transition targets it here.
 * Qualify accepts NEW or CONTACTED (LP0 widening: no markContacted endpoint).
 */
const ALLOWED_TRANSITIONS: Readonly<Record<LeadStatus, readonly LeadStatus[]>> =
  {
    NEW: ["QUALIFIED", "DISQUALIFIED"],
    CONTACTED: ["QUALIFIED", "DISQUALIFIED"],
    QUALIFIED: ["DISQUALIFIED", "CONVERTED"],
    DISQUALIFIED: ["NEW"],
    CONVERTED: [],
  }

export function canTransition(from: LeadStatus, to: LeadStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to)
}

/**
 * LEAD-R6 — disqualifying REQUIRES a non-empty reason. The route schema
 * already rejects a missing/blank reason with 422; this is the
 * service-level check for direct callers.
 */
export function hasDisqualifyReason(
  reason: string | undefined | null
): boolean {
  return typeof reason === "string" && reason.trim().length > 0
}

/**
 * LEAD-R7 — status changes only through the lifecycle methods. A generic
 * update MUST NOT accept a status field; `UpdateLeadSchema` is not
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
 * CAM-R2 — first-touch attribution is immutable. A generic update MUST
 * NOT accept a `campaign_id` field; `UpdateLeadSchema` carries no such
 * field, so Zod strips the key, and the service must inspect the raw
 * body. Returns true when the raw patch carries a campaign_id field.
 */
export function patchHasCampaignId(raw: unknown): boolean {
  return (
    typeof raw === "object" &&
    raw !== null &&
    "campaign_id" in raw &&
    (raw as Record<string, unknown>)["campaign_id"] !== undefined
  )
}

/**
 * Maps the Party port's assertActiveCustomer reasons to Lead error codes.
 * Party-side: party_missing → PARTY_NOT_FOUND (404), role_missing →
 * PARTY_ROLE_NOT_FOUND (404), inactive → PARTY_ROLE_INACTIVE (409).
 * Lead-side: a missing Party (or a Party without the CUSTOMER role) is
 * CRM_PARTY_NOT_FOUND (404); an inactive role is CRM_PARTY_ROLE_NOT_ACTIVE
 * (422 per SPEC §6.5, not the Party map's 409).
 */
export function mapPartyNotActiveReason(
  reason: "party_not_found" | "party_not_customer" | "party_inactive"
): LeadErrorCode {
  if (reason === "party_inactive")
    return LeadErrorCode.CRM_PARTY_ROLE_NOT_ACTIVE
  return LeadErrorCode.CRM_PARTY_NOT_FOUND
}

// ── exported rules object (Party pattern) ──────────────────────────────────

export const leadRules = {
  canQualify,
  canTransition,
  hasDisqualifyReason,
  patchHasStatus,
  patchHasCampaignId,
  mapPartyNotActiveReason,
}

export type LeadRules = typeof leadRules
