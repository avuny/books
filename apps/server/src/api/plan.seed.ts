import {
  SYSTEM_PLANS,
  systemPlanEntitlements,
} from "@avuny/contracts/entitlement"
import {
  and,
  eq,
  planEntitlements,
  planVersions,
  plans,
  type Database,
} from "@avuny/db"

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

      // Entitlements hang off a plan version (Q20). Use the published one, creating version 1 when
      // the plan has none (a plan row made by hand or by an older migration).
      let [version] = await tx
        .select({ id: planVersions.id })
        .from(planVersions)
        .where(
          and(
            eq(planVersions.planId, row.id),
            eq(planVersions.status, "published")
          )
        )
      if (!version) {
        ;[version] = await tx
          .insert(planVersions)
          .values({
            planId: row.id,
            version: 1,
            status: "published",
            reason: "Starter seed",
            publishedAt: new Date(),
          })
          .returning({ id: planVersions.id })
      }
      if (!version) continue

      const added = await tx
        .insert(planEntitlements)
        .values(
          systemPlanEntitlements(def).map((e) => ({
            planVersionId: version.id,
            key: e.key,
            kind: "module" as const,
            value: e.value,
          }))
        )
        .onConflictDoNothing({
          target: [planEntitlements.planVersionId, planEntitlements.key],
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
