import { OpportunityErrorCode } from "@avuny/contracts/opportunity"
import type { OpportunityStage } from "@avuny/contracts/opportunity"

/**
 * Allowed stage transitions (SPEC §3.1). Open stages may move forward or
 * backward between each other; WON is terminal; LOST reopens to
 * NEGOTIATION only. A move to the same stage is not a transition.
 */
const ALLOWED_TRANSITIONS: Readonly<
  Record<OpportunityStage, readonly OpportunityStage[]>
> = {
  PROSPECTING: ["QUALIFICATION", "PROPOSAL", "NEGOTIATION"],
  QUALIFICATION: ["PROSPECTING", "PROPOSAL", "NEGOTIATION"],
  PROPOSAL: ["PROSPECTING", "QUALIFICATION", "NEGOTIATION"],
  NEGOTIATION: ["PROSPECTING", "QUALIFICATION", "PROPOSAL", "WON", "LOST"],
  WON: [],
  LOST: ["NEGOTIATION"],
}

export function canAdvance(
  from: OpportunityStage,
  to: OpportunityStage
): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to)
}

/**
 * DEAL-R5 — winning requires NEGOTIATION and a converted Party; losing
 * requires NEGOTIATION and a reason; reopening requires LOST.
 */
export function canWin(from: OpportunityStage): boolean {
  return from === "NEGOTIATION"
}

export function canLose(from: OpportunityStage): boolean {
  return from === "NEGOTIATION"
}

export function canReopen(from: OpportunityStage): boolean {
  return from === "LOST"
}

/**
 * DEAL-R5 — losing REQUIRES a non-empty reason. The route schema
 * already rejects a missing/blank reason with 422; this is the
 * service-level check for direct callers.
 */
export function hasLostReason(reason: string | undefined | null): boolean {
  return typeof reason === "string" && reason.trim().length > 0
}

/**
 * DEAL-R6 / DEAL-R2 — stage changes only through the lifecycle methods,
 * and lead_id is immutable. A generic update MUST NOT accept a stage or
 * leadId field; `UpdateOpportunitySchema` is not `.strict()` so Zod
 * strips the keys, and the service must inspect the raw body. Returns
 * true when the raw patch carries a stage or leadId field.
 */
export function patchHasForbiddenField(raw: unknown): boolean {
  if (typeof raw !== "object" || raw === null) return false
  const record = raw as Record<string, unknown>
  return (
    ("stage" in record && record["stage"] !== undefined) ||
    ("leadId" in record && record["leadId"] !== undefined)
  )
}

/**
 * DEAL-R3 — amounts are digit strings of minor units (the wire form).
 * The route schema already enforces this; this is the service-level
 * check for direct callers. Returns the minor units as a number for
 * storage (bigint number mode, exact up to 2^53 - 1; the schema caps
 * the wire form at 15 digits, below that bound).
 */
export function parseAmountMinor(
  value: string | undefined | null
): number | null {
  if (typeof value !== "string") return null
  if (!/^\d{1,15}$/.test(value.trim())) return null
  return Number(value.trim())
}

/**
 * Maps the Party port's assertActiveCustomer reasons to Opportunity
 * error codes. A missing Party (or a Party without the CUSTOMER role)
 * is CRM_PARTY_NOT_FOUND (404); an inactive role is
 * CRM_PARTY_ROLE_NOT_ACTIVE (422 per SPEC §6.5).
 */
export function mapPartyNotActiveReason(
  reason: "party_not_found" | "party_not_customer" | "party_inactive"
): OpportunityErrorCode {
  if (reason === "party_inactive")
    return OpportunityErrorCode.CRM_PARTY_ROLE_NOT_ACTIVE
  return OpportunityErrorCode.CRM_PARTY_NOT_FOUND
}

// ── exported rules object (Party pattern) ──────────────────────────────────

export const opportunityRules = {
  canAdvance,
  canWin,
  canLose,
  canReopen,
  hasLostReason,
  patchHasForbiddenField,
  parseAmountMinor,
  mapPartyNotActiveReason,
}

export type OpportunityRules = typeof opportunityRules
