import type {
  AssetHandoverStatus,
  ChecklistInstanceItemStatus,
  ChecklistInstanceStatus,
  FinalSettlementStatus,
} from "../types.js"

/**
 * Pure UI transition rules for onboarding. These mirror the server rules
 * so the UI only offers moves the server accepts; the server is the
 * authority and refuses anything else.
 */

/** Instance items: PENDING completes or skips; COMPLETED/SKIPPED reopens. */
export function canCompleteChecklistInstanceItem(
  status: ChecklistInstanceItemStatus
): boolean {
  return status === "PENDING"
}

/**
 * Required items cannot be skipped — but the instance-item DTO carries
 * no `isRequired` (that lives on the template item), so the UI offers
 * skip for every PENDING item and the server refuses a required one
 * (409). Do not re-add a client-side required check without a DTO field.
 */
export function canSkipChecklistInstanceItem(
  status: ChecklistInstanceItemStatus
): boolean {
  return status === "PENDING"
}

export function canReopenChecklistInstanceItem(
  status: ChecklistInstanceItemStatus
): boolean {
  return status === "COMPLETED" || status === "SKIPPED"
}

/** Cancel: NOT_STARTED/IN_PROGRESS → CANCELLED; COMPLETED/CANCELLED refuse (409). */
export function canCancelChecklistInstance(
  status: ChecklistInstanceStatus
): boolean {
  return status === "NOT_STARTED" || status === "IN_PROGRESS"
}

/** A completed checklist cannot be deleted (R1 copy: checklistInstance.delete.description). */
export function canDeleteChecklistInstance(
  status: ChecklistInstanceStatus
): boolean {
  return status !== "COMPLETED"
}

/** Handovers: PENDING → HANDED_OVER. */
export function canCompleteAssetHandover(status: AssetHandoverStatus): boolean {
  return status === "PENDING"
}

/** Settlement lifecycle (DRAFT → REVIEWED → APPROVED → POSTED). */
export function canReviewFinalSettlement(
  status: FinalSettlementStatus
): boolean {
  return status === "DRAFT"
}

export function canApproveFinalSettlement(
  status: FinalSettlementStatus
): boolean {
  return status === "REVIEWED"
}

/** Post is offered while APPROVED; the server refuses until the
 * accounting owner lands SALARIES_PAYABLE + the final_settlement event
 * (D-ONB-2, HR_FINAL_SETTLEMENT_POSTING_UNAVAILABLE 409). */
export function canPostFinalSettlement(status: FinalSettlementStatus): boolean {
  return status === "APPROVED"
}

/** Settlement delete: DRAFT only. */
export function canDeleteFinalSettlement(
  status: FinalSettlementStatus
): boolean {
  return status === "DRAFT"
}

/** Settlement lines change only while the settlement is DRAFT. */
export function canEditFinalSettlementLine(
  status: FinalSettlementStatus
): boolean {
  return status === "DRAFT"
}

export const SETTLEMENT_ACTIONS: Readonly<
  Record<FinalSettlementStatus, readonly ("review" | "approve" | "post")[]>
> = {
  DRAFT: ["review"],
  REVIEWED: ["approve"],
  APPROVED: ["post"],
  POSTED: [],
}

export function allowedSettlementActions(
  status: FinalSettlementStatus
): readonly ("review" | "approve" | "post")[] {
  return SETTLEMENT_ACTIONS[status]
}
