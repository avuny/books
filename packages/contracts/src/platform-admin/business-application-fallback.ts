/**
 * Mode fallback for organizations with several Business Applications (#734,
 * SPEC section 7: "When a selected mode becomes unavailable, resolve to primary
 * application's fallback. If the primary fallback is inaccessible to a role,
 * choose the first deterministic mode with at least one authorized destination.
 * If none exists, show an empty/no-workspace state; never grant access to force
 * a fallback.").
 *
 * A pure function over data the caller already resolved. It does not read roles,
 * entitlements or navigation (those are #735/#736): callers pass, for each mode,
 * how many destinations the user is authorized for, and the function never
 * changes that number.
 */

export interface BaFallbackMode {
  key: string
  isDefault: boolean
  sortOrder: number
  /** Destinations in this mode the current user may open. 0 means unusable. */
  authorizedDestinations: number
}

export interface BaFallbackAssignment {
  applicationKey: string
  isPrimary: boolean
  /** Modes of the pinned published version only. */
  modes: readonly BaFallbackMode[]
}

export interface BaModeSelection {
  applicationKey: string
  modeKey: string
}

export type BaResolvedMode =
  | {
      kind: "selected" | "primary-fallback" | "first-authorized"
      applicationKey: string
      modeKey: string
    }
  | { kind: "none" }

const byOrder = (a: BaFallbackMode, b: BaFallbackMode) =>
  a.sortOrder - b.sortOrder || a.key.localeCompare(b.key)

const usable = (m: BaFallbackMode) => m.authorizedDestinations > 0

/**
 * Fallback never lands in the POS register while another usable mode exists (#622 slice 4);
 * an explicit stored selection of POS is still honoured above. A POS-only assignment is the
 * exception, so the organization is not bricked into an empty workspace.
 */
const neverFallback = (m: BaFallbackMode) => m.key === "pos"

export function resolveBaMode(
  assignments: readonly BaFallbackAssignment[],
  selected?: BaModeSelection | null
): BaResolvedMode {
  // 1. A stored preference only counts while it still exists and is usable.
  if (selected) {
    const a = assignments.find(
      (x) => x.applicationKey === selected.applicationKey
    )
    const m = a?.modes.find((x) => x.key === selected.modeKey)
    if (a && m && usable(m))
      return {
        kind: "selected",
        applicationKey: a.applicationKey,
        modeKey: m.key,
      }
  }
  const hasNonPosAlternative = assignments.some((a) =>
    a.modes.some((m) => usable(m) && !neverFallback(m))
  )
  const fallbackUsable = (m: BaFallbackMode) =>
    usable(m) && !(neverFallback(m) && hasNonPosAlternative)

  // 2. The primary application's default mode, if the user can use it.
  const primary = assignments.find((x) => x.isPrimary)
  const primaryDefault = primary?.modes.find((m) => m.isDefault)
  if (primary && primaryDefault && fallbackUsable(primaryDefault))
    return {
      kind: "primary-fallback",
      applicationKey: primary.applicationKey,
      modeKey: primaryDefault.key,
    }
  // 3. First usable mode: primary first, then by application key; modes by order.
  const ordered = [...assignments].sort(
    (a, b) =>
      Number(b.isPrimary) - Number(a.isPrimary) ||
      a.applicationKey.localeCompare(b.applicationKey)
  )
  for (const a of ordered) {
    const m = [...a.modes].sort(byOrder).find(fallbackUsable)
    if (m)
      return {
        kind: "first-authorized",
        applicationKey: a.applicationKey,
        modeKey: m.key,
      }
  }
  // 4. Nothing usable: an empty workspace. Never grant access to force a mode.
  return { kind: "none" }
}
