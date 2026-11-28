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
        })
        .onConflictDoNothing({ target: plans.code })
        .returning({ id: plans.id })

      const created = inserted.length > 0
      if (created) plansCreated += 1

      // Starter data goes in exactly once per plan, tracked by `metadata.starterSeeded`. The row may
      // already exist (migration 0039 creates `legacy`), so this is not tied to the insert above.
      // After that the plan is admin-owned: nothing is added, changed or re-added.
      const [row] = await tx
        .select({ id: plans.id, metadata: plans.metadata })
        .from(plans)
        .where(eq(plans.code, def.code))
      if (!row || (row.metadata as { starterSeeded?: boolean }).starterSeeded)
        continue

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
      await tx
        .update(plans)
        .set({
          metadata: {
            ...row.metadata,
            starterSeeded: true,
            ...(def.isDefaultForNewOrgs ? { defaultForNewOrgs: true } : {}),
          },
        })
        .where(eq(plans.id, row.id))
    }
  }

  return { plansCreated, entitlementsInserted }
}
