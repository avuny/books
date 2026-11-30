import type { ActivityStatus } from "@avuny/contracts/activity"

/** A row reduced to the fields the status derivation reads. */
export type ActivityStatusRow = {
  completedAt: Date | null
  cancelledAt: Date | null
}

/**
 * ACT-D1 — status is DERIVED from completed_at / cancelled_at; there is
 * no stored status column (SPEC §3.1).
 */
export function deriveActivityStatus(row: ActivityStatusRow): ActivityStatus {
  if (row.completedAt !== null) return "COMPLETED"
  if (row.cancelledAt !== null) return "CANCELLED"
  return "OPEN"
}

/** True when the activity is OPEN (neither completed nor cancelled). */
export function isActivityOpen(row: ActivityStatusRow): boolean {
  return deriveActivityStatus(row) === "OPEN"
}

/**
 * ACT-R4 — a generic PATCH must not carry a status field. The schema
 * strips unknown keys, so the service/route sees the raw body.
 */
export function patchHasStatusField(raw: unknown): boolean {
  if (raw === null || typeof raw !== "object") return false
  const keys = ["status", "completedAt", "cancelledAt"]
  return keys.some((k) => k in (raw as Record<string, unknown>))
}

/**
 * ACT-R4 — lead_id / opportunity_id / type are immutable after creation.
 * The schema strips them, so the service/route sees the raw body.
 */
export function patchHasImmutableField(raw: unknown): boolean {
  if (raw === null || typeof raw !== "object") return false
  const keys = ["leadId", "opportunityId", "type"]
  return keys.some((k) => k in (raw as Record<string, unknown>))
}
