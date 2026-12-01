import type {
  FeatureFactsProvider,
  FeatureSwitchFacts,
} from "@avuny/entitlements"
import type { DB, Tx } from "@avuny/db"

/**
 * Facts `canDisable` needs, one entry per feature key, supplied by the module that owns the
 * feature (drafts that depend on it, usage, dependents, one-way locks). A feature registers here
 * in the same PR that adds its key to the catalog (FEATURES-SPEC R7). A key with no entry has no
 * known blockers.
 */
export type FeatureFactsFn = (
  tx: DB | Tx,
  orgId: string
) => Promise<FeatureSwitchFacts>

export const FEATURE_FACTS: Record<string, FeatureFactsFn> = {}

export const featureFactsProvider: FeatureFactsProvider = {
  async facts(tx, orgId, key) {
    const fn = FEATURE_FACTS[key]
    if (fn) return fn(tx, orgId)
    return { touches: "none", enabledDependents: [], draftCount: 0 }
  },
}
