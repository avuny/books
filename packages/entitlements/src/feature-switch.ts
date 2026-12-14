import { organizationFeatures, type DB, type Tx } from "@avuny/db"
import {
  canDisable,
  type CanDisableInput,
  type DisableBlocker,
} from "./can-disable.js"
import { getEntitlementSnapshot } from "./recompute.js"
import { recomputeEntitlements } from "./recompute.js"

/**
 * Organization feature switch (FEATURES-SPEC 6 and 8b). Enabling needs the plan to include the
 * feature. Disabling runs `canDisable` on facts the owning module supplies (drafts, usage,
 * dependents, one-way locks), so this package names no feature. Writes the switch and recomputes
 * the snapshot in the same transaction (R5).
 */

export type FeatureSwitchFacts = Omit<CanDisableInput, "key">

/** Each feature's owning module supplies its facts; the package stays free of feature knowledge. */
export interface FeatureFactsProvider {
  facts(tx: DB | Tx, orgId: string, key: string): Promise<FeatureSwitchFacts>
  /** Setup steps still missing before the feature can be switched on (FEATURES-SPEC 6, needs setup). Empty or absent means ready. */
  setupMissing?(tx: DB | Tx, orgId: string, key: string): Promise<string[]>
}

export type FeatureSwitchResult =
  | { ok: true; changed: boolean }
  | { ok: false; code: "FEATURE_NOT_IN_PLAN" | "FEATURE_FROZEN" }
  | { ok: false; code: "FEATURE_NEEDS_SETUP"; missing: string[] }
  | { ok: false; code: "FEATURE_CANNOT_DISABLE"; blockers: DisableBlocker[] }

export async function setOrganizationFeature(
  tx: DB | Tx,
  provider: FeatureFactsProvider,
  input: {
    orgId: string
    key: string
    enabled: boolean
    actorId?: string | null
  }
): Promise<FeatureSwitchResult> {
  const { orgId, key, enabled } = input
  if (!key.startsWith("feature.")) throw new Error(`Not a feature key: ${key}`)

  const snapshot = await getEntitlementSnapshot(tx, orgId)
  const state = snapshot.featureStates?.[key]

  if (enabled) {
    if (state === "frozen") return { ok: false, code: "FEATURE_FROZEN" }
    if (state === undefined || state === "locked")
      return { ok: false, code: "FEATURE_NOT_IN_PLAN" }
    if (state === "enabled") return { ok: true, changed: false }
    const missing = (await provider.setupMissing?.(tx, orgId, key)) ?? []
    if (missing.length > 0)
      return { ok: false, code: "FEATURE_NEEDS_SETUP", missing }
  } else {
    if (state === "off") return { ok: true, changed: false }
    const facts = await provider.facts(tx, orgId, key)
    const check = canDisable({ key, ...facts })
    if (!check.ok)
      return {
        ok: false,
        code: "FEATURE_CANNOT_DISABLE",
        blockers: check.blockers,
      }
  }

  await tx
    .insert(organizationFeatures)
    .values({
      orgId,
      featureKey: key,
      enabled,
      changedBy: input.actorId ?? null,
    })
    .onConflictDoUpdate({
      target: [organizationFeatures.orgId, organizationFeatures.featureKey],
      set: { enabled, changedBy: input.actorId ?? null, changedAt: new Date() },
    })
  await recomputeEntitlements(tx, orgId, {
    cause: `feature_switch:${key}:${enabled ? "on" : "off"}`,
    actorId: input.actorId ?? null,
  })
  return { ok: true, changed: true }
}
