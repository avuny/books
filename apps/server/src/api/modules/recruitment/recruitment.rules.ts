import type {
  ApplicationStage,
  JobOpeningStatus,
  OfferStatus,
} from "@avuny/contracts/recruitment"
import { APPLICATION_STAGE_TRANSITIONS } from "@avuny/contracts/recruitment"

/**
 * Pure, unit-testable transition/validation rules; no I/O.
 * (lead.rules.ts pattern.)
 */

/* ---------- job openings ---------- */

/**
 * Allowed opening status transitions (D-REC-18). `open` covers both
 * DRAFT -> OPEN and ON_HOLD -> OPEN (a held opening reopens the same
 * way). FILLED and CLOSED are terminal.
 */
const OPENING_TRANSITIONS: Readonly<
  Record<JobOpeningStatus, readonly JobOpeningStatus[]>
> = {
  DRAFT: ["OPEN", "CLOSED"],
  OPEN: ["ON_HOLD", "FILLED", "CLOSED"],
  ON_HOLD: ["OPEN", "FILLED", "CLOSED"],
  FILLED: [],
  CLOSED: [],
}

export function canOpeningTransition(
  from: JobOpeningStatus,
  to: JobOpeningStatus
): boolean {
  return OPENING_TRANSITIONS[from].includes(to)
}

export function canOpenOpening(status: JobOpeningStatus): boolean {
  return canOpeningTransition(status, "OPEN")
}

export function canHoldOpening(status: JobOpeningStatus): boolean {
  return canOpeningTransition(status, "ON_HOLD")
}

export function canFillOpening(status: JobOpeningStatus): boolean {
  return canOpeningTransition(status, "FILLED")
}

export function canCloseOpening(status: JobOpeningStatus): boolean {
  return canOpeningTransition(status, "CLOSED")
}

/** A status key in a PATCH body must be rejected with 409, never applied. */
export function patchHasStatus(raw: unknown): boolean {
  return (
    typeof raw === "object" &&
    raw !== null &&
    "status" in raw &&
    (raw as Record<string, unknown>).status !== undefined
  )
}

/* ---------- applications ---------- */

/** Allowed stage transitions (D-REC-7). REJECTED is terminal. */
export function canMoveApplication(
  from: ApplicationStage,
  to: ApplicationStage
): boolean {
  return APPLICATION_STAGE_TRANSITIONS[from].includes(to)
}

/** A rejection needs a non-empty reason (SPEC §3). */
export function hasRejectReason(raw: unknown): boolean {
  if (typeof raw !== "object" || raw === null) return false
  const reason = (raw as Record<string, unknown>).reason
  return typeof reason === "string" && reason.trim().length > 0
}

/** Hire is only possible from OFFER (D-REC-8). */
export function canHireApplication(stage: ApplicationStage): boolean {
  return stage === "OFFER"
}

/** A stage key in a generic update must be rejected with 409, never applied. */
export function patchHasStage(raw: unknown): boolean {
  return (
    typeof raw === "object" &&
    raw !== null &&
    "stage" in raw &&
    (raw as Record<string, unknown>).stage !== undefined
  )
}

/* ---------- offers ---------- */

/**
 * H12 (D-REC-4): the actor who created the offer cannot approve it.
 * The UI hides approve for the creator; the server refuses it.
 */
export function canApproveOffer(
  createdBy: string,
  actorId: string
): boolean {
  return createdBy !== actorId
}

/**
 * Offer status moves through the lifecycle endpoints only:
 * approve is DRAFT -> SENT; record-outcome is SENT -> ACCEPTED /
 * DECLINED / EXPIRED. Any other move is refused.
 */
export function canApproveOfferStatus(status: OfferStatus): boolean {
  return status === "DRAFT"
}

export function canRecordOfferOutcome(status: OfferStatus): boolean {
  return status === "SENT"
}

/** Terms change only while DRAFT (D-REC-24). */
export function canEditOffer(status: OfferStatus): boolean {
  return status === "DRAFT"
}

export const recruitmentRules = {
  canOpeningTransition,
  canOpenOpening,
  canHoldOpening,
  canFillOpening,
  canCloseOpening,
  patchHasStatus,
  canMoveApplication,
  hasRejectReason,
  canHireApplication,
  patchHasStage,
  canApproveOffer,
  canApproveOfferStatus,
  canRecordOfferOutcome,
  canEditOffer,
}
