/**
 * `canDisable` (FEATURES-SPEC sections 6 and 8b, owner decisions D4, D7, D9). A pure check: the
 * caller loads the facts, this returns the blockers as data so Settings can show what to fix.
 * Nothing here changes data.
 */

/** How a feature touches posted data (FEATURES-SPEC section 6). */
export type TouchesPostedData =
  "none" | "new_documents" | "structural" | "irreversible"

export type DisableBlocker =
  | { code: "FEATURE_IRREVERSIBLE"; key: string }
  | { code: "FEATURE_LOCKED_IN_USE"; key: string; reason: string }
  | { code: "FEATURE_IN_USE"; key: string; count: number }
  | { code: "FEATURE_HAS_DRAFTS"; key: string; count: number }
  | { code: "FEATURE_HAS_DEPENDENTS"; key: string; dependents: string[] }

export interface CanDisableInput {
  key: string
  touches: TouchesPostedData
  /** Enabled features and modules that list `key` in `requires`. */
  enabledDependents: readonly string[]
  /** Unresolved drafts that depend on the feature (D4). */
  draftCount: number
  /**
   * Structural features switch off only while unused (D9). `usedCount` is how many records use
   * the feature (for example bins in stock lines). Ignored for other classes.
   */
  usedCount?: number
  /** Set when a one-way lock has been reached (second warehouse, first foreign-currency document). */
  lockedReason?: string | null
}

export type CanDisableResult =
  { ok: true } | { ok: false; blockers: DisableBlocker[] }

export function canDisable(input: CanDisableInput): CanDisableResult {
  const blockers: DisableBlocker[] = []
  const { key } = input

  if (input.touches === "irreversible") {
    blockers.push({ code: "FEATURE_IRREVERSIBLE", key })
  }
  if (input.lockedReason) {
    blockers.push({
      code: "FEATURE_LOCKED_IN_USE",
      key,
      reason: input.lockedReason,
    })
  }
  if (input.touches === "structural" && (input.usedCount ?? 0) > 0) {
    blockers.push({ code: "FEATURE_IN_USE", key, count: input.usedCount! })
  }
  if (input.draftCount > 0) {
    blockers.push({ code: "FEATURE_HAS_DRAFTS", key, count: input.draftCount })
  }
  if (input.enabledDependents.length > 0) {
    blockers.push({
      code: "FEATURE_HAS_DEPENDENTS",
      key,
      dependents: [...input.enabledDependents],
    })
  }
  return blockers.length === 0 ? { ok: true } : { ok: false, blockers }
}
