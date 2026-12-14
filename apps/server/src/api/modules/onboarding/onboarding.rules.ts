import type { EmployeeStatus } from "@avuny/contracts/employee"
import type {
  ChecklistInstanceItemStatus,
  ChecklistInstanceStatus,
  ChecklistTemplateType,
  FinalSettlementLineKind,
  FinalSettlementStatus,
} from "@avuny/contracts/onboarding"
import {
  CHECKLIST_INSTANCE_OPEN_STATUSES,
  FINAL_SETTLEMENT_PENDING_STATUSES,
} from "@avuny/contracts/onboarding"

/**
 * Pure, unit-testable transition/validation rules; no I/O.
 * (lead.rules.ts pattern.)
 */

/* ---------- checklist instances ---------- */

/**
 * An instance may start only while the employee is DRAFT or ACTIVE
 * (endpoints.md R2 contract). A TERMINATED employee never starts a
 * new instance; ON_LEAVE / SUSPENDED do not start one either.
 */
export function employeeCanStartInstance(status: EmployeeStatus): boolean {
  return status === "DRAFT" || status === "ACTIVE"
}

/** Open instance statuses (NOT_STARTED / IN_PROGRESS). */
export function isInstanceOpen(status: ChecklistInstanceStatus): boolean {
  return (
    CHECKLIST_INSTANCE_OPEN_STATUSES as readonly string[]
  ).includes(status)
}

/**
 * Cancel is NOT_STARTED / IN_PROGRESS -> CANCELLED. COMPLETED and
 * CANCELLED are terminal.
 */
export function canCancelInstance(status: ChecklistInstanceStatus): boolean {
  return status === "NOT_STARTED" || status === "IN_PROGRESS"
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

/* ---------- checklist instance items ---------- */

/** Complete / skip act on PENDING items only. */
export function canCompleteInstanceItem(
  status: ChecklistInstanceItemStatus
): boolean {
  return status === "PENDING"
}

/**
 * Skip acts on PENDING items only, and a required item is never
 * skipped (hr_checklist_instance_items comment: "a skipped required
 * item is refused by the service").
 */
export function canSkipInstanceItem(
  status: ChecklistInstanceItemStatus,
  isRequired: boolean
): boolean {
  return status === "PENDING" && !isRequired
}

/** Reopen acts on COMPLETED / SKIPPED items only. */
export function canReopenInstanceItem(
  status: ChecklistInstanceItemStatus
): boolean {
  return status === "COMPLETED" || status === "SKIPPED"
}

/** The instance is done when no PENDING item remains. */
export function isInstanceFinished(counts: {
  total: number
  completed: number
  skipped: number
}): boolean {
  return counts.total > 0 && counts.completed + counts.skipped >= counts.total
}

/* ---------- final settlements ---------- */

/** Pending settlement statuses for canDisable (D-ONB-15). */
export function isSettlementPending(status: FinalSettlementStatus): boolean {
  return (
    FINAL_SETTLEMENT_PENDING_STATUSES as readonly string[]
  ).includes(status)
}

/** Review moves DRAFT -> REVIEWED only. */
export function canReviewSettlement(status: FinalSettlementStatus): boolean {
  return status === "DRAFT"
}

/** Approve moves REVIEWED -> APPROVED only. */
export function canApproveSettlement(status: FinalSettlementStatus): boolean {
  return status === "REVIEWED"
}

/** Delete is DRAFT only. */
export function canDeleteSettlement(status: FinalSettlementStatus): boolean {
  return status === "DRAFT"
}

/** Lines change only while the settlement is DRAFT (D-ONB-1). */
export function canEditSettlementLine(status: FinalSettlementStatus): boolean {
  return status === "DRAFT"
}

/**
 * H12 (D-ONB-1): the actor who created the settlement cannot approve it.
 * The UI hides approve for the creator; the server refuses it.
 */
export function canApproveSettlementActor(
  createdBy: string,
  actorId: string
): boolean {
  return createdBy !== actorId
}

/* ---------- settlement lines ---------- */

/**
 * Sign rule (D-ONB-1, service-enforced): LEAVE_PAYOUT, SALARY_TO_DATE
 * and OTHER_EARNING are >= 0; LOAN_RECOVERY, ADVANCE_RECOVERY and
 * OTHER_DEDUCTION are <= 0. Amounts travel as minor-unit strings
 * (H2); BigInt keeps the comparison exact.
 */
const EARNING_KINDS: readonly FinalSettlementLineKind[] = [
  "LEAVE_PAYOUT",
  "SALARY_TO_DATE",
  "OTHER_EARNING",
]

export function lineSignValid(
  kind: FinalSettlementLineKind,
  amountMinor: string
): boolean {
  const amount = BigInt(amountMinor)
  if (EARNING_KINDS.includes(kind)) return amount >= 0n
  return amount <= 0n
}

/**
 * Settlement totals, derived from the lines at read time (the
 * settlement row stores no amounts, so it can never drift from its
 * lines — hr_final_settlements comment, H2).
 *
 * - totalEarningsMinor: sum of the earning kinds (>= 0).
 * - totalRecoveriesMinor: MAGNITUDE of the recovery/deduction kinds
 *   (sum of -amount, >= 0).
 * - netMinor: earnings − recoveries (may be negative).
 * - unrecoveredMinor: the recovery amount that exceeds earnings,
 *   i.e. max(0, −net) — the part that cannot be netted off and stays
 *   owed by the employee (SPEC §4 R3: shown, never written off).
 *
 * This is a lines-only derivation: it does NOT compare against the
 * outstanding loan/advance balances in expenses (that comparison is
 * the per-line D-ONB-4 cap, enforced through the sources port at
 * line creation). The totals definition is a proposal for rotation
 * review (D-ONB-1).
 *
 * Callers pass Drizzle rows, whose kind is a plain string (the
 * column is text, CHECK-constrained to FinalSettlementLineKind);
 * the helper narrows it for the membership test.
 */
export function computeSettlementTotals(
  lines: readonly { kind: string; amountMinor: string | number }[]
): {
  totalEarningsMinor: string
  totalRecoveriesMinor: string
  netMinor: string
  unrecoveredMinor: string
} {
  let earnings = 0n
  let recoveries = 0n
  for (const line of lines) {
    const amount = BigInt(line.amountMinor)
    if (EARNING_KINDS.includes(line.kind as FinalSettlementLineKind)) {
      earnings += amount
    } else {
      recoveries += -amount
    }
  }
  const net = earnings - recoveries
  return {
    totalEarningsMinor: earnings.toString(),
    totalRecoveriesMinor: recoveries.toString(),
    netMinor: net.toString(),
    unrecoveredMinor: (net < 0n ? -net : 0n).toString(),
  }
}

/* ---------- business dates (H3) ---------- */

/** "YYYY-MM-DD" + N days, computed in UTC so DST never shifts a date. */
export function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/**
 * "Today" as a YYYY-MM-DD date in the organisation timezone
 * (H3: dates use the organisation time zone, never UTC).
 */
export function todayInTimezone(timeZone: string, now: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now)
}

/**
 * The template type of an instance row, resolved from its template.
 * A live instance always has a live template (template delete is
 * refused while instances exist); the "ONBOARDING" fallback only
 * guards a corrupt row and must never be relied on.
 */
export function resolveInstanceType(
  templateType: ChecklistTemplateType | null | undefined
): ChecklistTemplateType {
  return templateType ?? "ONBOARDING"
}

export const onboardingRules = {
  employeeCanStartInstance,
  isInstanceOpen,
  canCancelInstance,
  patchHasStatus,
  canCompleteInstanceItem,
  canSkipInstanceItem,
  canReopenInstanceItem,
  isInstanceFinished,
  isSettlementPending,
  canReviewSettlement,
  canApproveSettlement,
  canDeleteSettlement,
  canEditSettlementLine,
  canApproveSettlementActor,
  lineSignValid,
  computeSettlementTotals,
  addDays,
  todayInTimezone,
  resolveInstanceType,
}
