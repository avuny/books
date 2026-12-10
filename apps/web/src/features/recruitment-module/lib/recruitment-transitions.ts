import type {
  ApplicationStage,
  JobOpeningStatus,
} from "../types.js"

/**
 * Pure UI transition rules for recruitment. These mirror the server rules
 * (`apps/server/src/api/modules/recruitment/recruitment.rules.ts`) so the
 * UI only offers moves the server accepts; the server is the authority and
 * refuses anything else.
 */

export const OPENING_TRANSITIONS: Readonly<
  Record<JobOpeningStatus, readonly JobOpeningStatus[]>
> = {
  DRAFT: ["OPEN", "CLOSED"],
  OPEN: ["ON_HOLD", "FILLED", "CLOSED"],
  ON_HOLD: ["OPEN", "FILLED", "CLOSED"],
  FILLED: [],
  CLOSED: [],
}

export function allowedOpeningActions(
  status: JobOpeningStatus,
): readonly JobOpeningStatus[] {
  return OPENING_TRANSITIONS[status]
}

export const APPLICATION_STAGE_TRANSITIONS: Readonly<
  Record<ApplicationStage, readonly ApplicationStage[]>
> = {
  APPLIED: ["SCREENING", "INTERVIEW", "OFFER", "HIRED", "REJECTED"],
  SCREENING: ["INTERVIEW", "OFFER", "HIRED", "REJECTED"],
  INTERVIEW: ["OFFER", "HIRED", "REJECTED"],
  OFFER: ["HIRED", "REJECTED"],
  HIRED: [],
  REJECTED: [],
}

export function allowedApplicationStages(
  stage: ApplicationStage,
): readonly ApplicationStage[] {
  return APPLICATION_STAGE_TRANSITIONS[stage]
}

/** Offer status changes are server-driven (approve / record-outcome), never a free transition. */
export function canEditOfferTerms(status: "DRAFT" | "SENT" | "ACCEPTED" | "DECLINED" | "EXPIRED"): boolean {
  return status === "DRAFT"
}
