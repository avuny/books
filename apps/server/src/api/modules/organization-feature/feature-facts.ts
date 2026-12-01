import type {
  FeatureFactsProvider,
  FeatureSwitchFacts,
} from "@avuny/entitlements"
import { and, eq, warehouses, type DB, type Tx } from "@avuny/db"
import { count } from "drizzle-orm"
import { paymentAccountsSetupMissing } from "../payment-account/index.js"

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

export const FEATURE_FACTS: Record<string, FeatureFactsFn> = {
  // One-way, locked at the second physical warehouse (owner decision D9). Before that it can be switched off.
  "feature.multi_warehouse": async (tx, orgId) => {
    const [row] = await tx
      .select({ n: count() })
      .from(warehouses)
      .where(
        and(
          eq(warehouses.orgId, orgId),
          eq(warehouses.type, "physical"),
          eq(warehouses.isSystem, false)
        )
      )
    return {
      touches: "none",
      enabledDependents: [],
      draftCount: 0,
      lockedReason:
        (row?.n ?? 0) > 1 ? "A second warehouse has been created." : null,
    }
  },
  // Part 1 has no document field yet, so no draft depends on it (FEATURES-SPEC 5.2, part 2 adds the drafts).
  "feature.payment_accounts": async () => ({
    touches: "new_documents",
    enabledDependents: [],
    draftCount: 0,
  }),
}

/** Setup steps a feature needs before it can be switched on (FEATURES-SPEC 6, needs setup). */
export const FEATURE_SETUP: Record<
  string,
  (tx: DB | Tx, orgId: string) => Promise<string[]>
> = {
  "feature.payment_accounts": paymentAccountsSetupMissing,
}

export const featureFactsProvider: FeatureFactsProvider = {
  async facts(tx, orgId, key) {
    const fn = FEATURE_FACTS[key]
    if (fn) return fn(tx, orgId)
    return { touches: "none", enabledDependents: [], draftCount: 0 }
  },
  async setupMissing(tx, orgId, key) {
    const fn = FEATURE_SETUP[key]
    return fn ? fn(tx, orgId) : []
  },
}
