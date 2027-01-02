import {
  isFiniteOnlyLimit,
  LIMIT_UNLIMITED,
  type AccessState,
  type EntitlementSnapshot,
} from "@avuny/contracts/entitlement"
import type { ProductModuleKey } from "@avuny/contracts/modules"
import type { DB, Tx } from "@avuny/db"

import { getEntitlementSnapshot } from "./recompute.js"
import {
  deriveRequestAccessState,
  loadRequestSubscription,
} from "./request-access.js"

/**
 * The shared entitlement port (FEATURES-SPEC section 9). One place that answers "may this
 * organization use X?" and "how many of Y may it have?", with the reason when the answer is no.
 * Reads the stored snapshot, so the answer matches the sidebar and the admin app. The pure
 * functions take a snapshot, so tests and jobs that already hold one pay no extra query.
 */

export type EffectiveReason =
  "locked" | "off" | "frozen" | "unknown_key" | "access_restricted"

export type EffectiveResult =
  { effective: true } | { effective: false; reason: EffectiveReason }

/** Module state in a snapshot. Unknown keys are not effective. */
export function isModuleEffective(
  snapshot: EntitlementSnapshot,
  key: ProductModuleKey
): EffectiveResult {
  const mod = snapshot.modules[key]
  if (!mod) return { effective: false, reason: "unknown_key" }
  if (mod.state === "enabled") return { effective: true }
  if (mod.state === "locked") return { effective: false, reason: "locked" }
  if (mod.state === "off") return { effective: false, reason: "off" }
  return { effective: false, reason: "frozen" }
}

/**
 * A `feature.*` key in a snapshot. A feature is effective when its resolved value is `true` or a
 * non-empty enum string. A missing key is `locked`: the plan does not include it.
 */
export function isFeatureEffective(
  snapshot: EntitlementSnapshot,
  key: string
): EffectiveResult {
  const state = snapshot.featureStates?.[key]
  if (state === "frozen") return { effective: false, reason: "frozen" }
  if (state === "off") return { effective: false, reason: "off" }
  const value = snapshot.features[key]
  if (value === undefined) return { effective: false, reason: "locked" }
  if (value === false || value === "")
    return { effective: false, reason: "off" }
  return { effective: true }
}

/** A `limit.*` value: `null` means unlimited, a number is the cap, `undefined` key means no cap set. */
export function limitFromSnapshot(
  snapshot: EntitlementSnapshot,
  key: string
): number | null {
  const value = snapshot.limits[key]
  // Storage and document quotas are never unlimited: a missing or -1 value allows nothing.
  if (isFiniteOnlyLimit(key)) {
    return typeof value === "number" && value >= 0 ? value : 0
  }
  if (value === undefined || value === LIMIT_UNLIMITED) return null
  return value
}

export type LimitCheck =
  | { allowed: true; limit: number | null }
  | { allowed: false; limit: number; current: number }

/** Creation is allowed while `current` is below the cap. Reads and edits are never limited (R12). */
export function checkLimit(
  snapshot: EntitlementSnapshot,
  key: string,
  current: number
): LimitCheck {
  const limit = limitFromSnapshot(snapshot, key)
  if (limit === null || current < limit) return { allowed: true, limit }
  return { allowed: false, limit, current }
}

export interface EntitlementPort {
  snapshot(orgId: string): Promise<EntitlementSnapshot>
  isModuleEffective(
    orgId: string,
    key: ProductModuleKey
  ): Promise<EffectiveResult>
  isFeatureEffective(orgId: string, key: string): Promise<EffectiveResult>
  /** Null = unlimited. */
  limitOf(orgId: string, key: string): Promise<number | null>
  checkLimit(orgId: string, key: string, current: number): Promise<LimitCheck>
  /**
   * The access state to judge a request by (#2239): the stored snapshot, narrowed by the
   * subscription row when a trial has ended and the sweep has not caught up. Never widens, never
   * writes; see `request-access.ts`.
   */
  accessStateForRequest(orgId: string): Promise<AccessState>
}

/** Port backed by the stored snapshot. Pass a transaction to read inside one. */
export function createEntitlementPort(db: DB | Tx): EntitlementPort {
  const snapshot = (orgId: string) => getEntitlementSnapshot(db, orgId)
  return {
    snapshot,
    async isModuleEffective(orgId, key) {
      return isModuleEffective(await snapshot(orgId), key)
    },
    async isFeatureEffective(orgId, key) {
      return isFeatureEffective(await snapshot(orgId), key)
    },
    async limitOf(orgId, key) {
      return limitFromSnapshot(await snapshot(orgId), key)
    },
    async checkLimit(orgId, key, current) {
      return checkLimit(await snapshot(orgId), key, current)
    },
    async accessStateForRequest(orgId) {
      const stored = await snapshot(orgId)
      // The extra row read happens only in the permissive case: an already-restricted or
      // already-suspended organization costs nothing more than it did before (#2265).
      if (stored.accessState === "restricted") return "restricted"
      if (stored.accessState === "suspended") return "suspended"
      return deriveRequestAccessState({
        stored: stored.accessState,
        subscription: await loadRequestSubscription(db, orgId),
        now: new Date(),
      })
    },
  }
}
