import {
  SYSTEM_PLANS,
  systemPlanEntitlements,
} from "@avuny/contracts/entitlement"
import { eq, planEntitlements, plans, type Database } from "@avuny/db"

export interface SyncSystemPlansSummary {
  plansCreated: number
  entitlementsInserted: number
}

/**
 * Idempotent deploy-time sync of the system plans (free, pro, max, legacy), SPEC Q1 to Q4, R20.
 * Takes its data from @avuny/contracts (SYSTEM_PLANS).
 *
 * Starter data only. Insert-only: an existing plan row and its entitlements are never changed,
 * because plans are configured in the admin app and the database is the source of truth.
 */
export async function syncSystemPlans(
  db: Database
): Promise<SyncSystemPlansSummary> {
  let plansCreated = 0
  let entitlementsInserted = 0

  {
    const tx = db
    for (const def of SYSTEM_PLANS) {
      const inserted = await tx
        .insert(plans)
        .values({
          code: def.code,
          name: def.name,
          tier: def.tier,
          isPublic: def.isPublic,
          isPurchasable: def.isPurchasable,
          trialDays: def.trialDays,
          sort: def.sort,
          metadata: def.isDefaultForNewOrgs ? { defaultForNewOrgs: true } : {},
        })
        .onConflictDoNothing({ target: plans.code })
        .returning({ id: plans.id })

      const created = inserted.length > 0
      if (created) plansCreated += 1

      // Existing plans are admin-owned: nothing is added or changed.
      if (!created) continue
      const [row] = inserted
      if (!row) continue

      const added = await tx
        .insert(planEntitlements)
        .values(
          systemPlanEntitlements(def).map((e) => ({
            planId: row.id,
            key: e.key,
            kind: "module" as const,
            value: e.value,
          }))
        )
        .onConflictDoNothing({
          target: [planEntitlements.planId, planEntitlements.key],
        })
        .returning({ id: planEntitlements.id })
      entitlementsInserted += added.length
    }
  }

  return { plansCreated, entitlementsInserted }
}
