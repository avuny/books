import { ATTACHMENT_STARTER_LIMITS } from "@avuny/contracts/attachment"
import {
  STARTER_FEATURES,
  STARTER_LIMITS,
  SYSTEM_PLANS,
  systemPlanEntitlements,
} from "@avuny/contracts/entitlement"
import { recomputeEntitlements } from "@avuny/entitlements"
import {
  and,
  eq,
  organizationFeatures,
  organizations,
  planEntitlements,
  planVersions,
  plans,
  sql,
  warehouses,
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

/**
 * One-time starter backfill of feature keys (`STARTER_FEATURES`) into the published version of
 * each system plan, so turning a behaviour into a feature does not take it away from anyone.
 * Tracked per plan in `metadata.featureBackfill`, so an admin who later removes a key from a plan
 * does not get it back. When something was added, every organization's snapshot is recomputed,
 * because the stored snapshot would otherwise lack the key (a missing key reads as locked).
 */
export async function backfillStarterFeatures(
  db: Database,
  options: { recompute?: boolean } = {}
): Promise<{ entitlementsInserted: number; orgsRecomputed: number }> {
  let entitlementsInserted = 0
  for (const def of SYSTEM_PLANS) {
    const [row] = await db
      .select({ id: plans.id, metadata: plans.metadata })
      .from(plans)
      .where(eq(plans.code, def.code))
    if (!row) continue
    const done = new Set(
      (row.metadata as { featureBackfill?: string[] }).featureBackfill ?? []
    )
    const todo = STARTER_FEATURES.filter(
      (f) => !done.has(f.key) && (!f.plans || f.plans.includes(def.code))
    )
    if (todo.length === 0) continue
    const [version] = await db
      .select({ id: planVersions.id })
      .from(planVersions)
      .where(
        and(
          eq(planVersions.planId, row.id),
          eq(planVersions.status, "published")
        )
      )
    if (!version) continue
    const added = await db
      .insert(planEntitlements)
      .values(
        todo.map((f) => ({
          planVersionId: version.id,
          key: f.key,
          kind: "feature" as const,
          value: f.value,
        }))
      )
      .onConflictDoNothing({
        target: [planEntitlements.planVersionId, planEntitlements.key],
      })
      .returning({ id: planEntitlements.id })
    entitlementsInserted += added.length
    await db
      .update(plans)
      .set({
        metadata: {
          ...row.metadata,
          featureBackfill: [...done, ...todo.map((f) => f.key)],
        },
      })
      .where(eq(plans.id, row.id))
  }
  // Organizations that already run more than one physical warehouse keep multi-warehouse switched
  // on: it is opt-in and locked in once a second warehouse exists (FEATURES-SPEC 5.1, D9).
  const multi = await db
    .select({ orgId: warehouses.orgId })
    .from(warehouses)
    .where(and(eq(warehouses.type, "physical"), eq(warehouses.isSystem, false)))
    .groupBy(warehouses.orgId)
    .having(sql`count(*) > 1`)
  let switchesInserted = 0
  if (multi.length > 0) {
    const added = await db
      .insert(organizationFeatures)
      .values(
        multi.map((m) => ({
          orgId: m.orgId,
          featureKey: "feature.multi_warehouse",
          enabled: true,
        }))
      )
      .onConflictDoNothing({
        target: [organizationFeatures.orgId, organizationFeatures.featureKey],
      })
      .returning({ orgId: organizationFeatures.orgId })
    switchesInserted = added.length
  }
  let orgsRecomputed = 0
  if (
    (entitlementsInserted > 0 || switchesInserted > 0) &&
    options.recompute !== false
  ) {
    const orgs = await db.select({ id: organizations.id }).from(organizations)
    for (const o of orgs) {
      await recomputeEntitlements(db, o.id, { cause: "plan_backfill" })
      orgsRecomputed += 1
    }
  }
  return { entitlementsInserted, orgsRecomputed }
}

/**
 * One-time starter backfill of the document quota limits (`STARTER_LIMITS`) into the published
 * version of each system plan. Every document type gets an explicit value on every plan (owner
 * direction 2026-12-02), `-1` meaning unlimited. Tracked per plan in `metadata.limitBackfill`, so an
 * admin who changes or removes a value does not get the starter value back. Counters start at zero
 * from the rollout: nothing is counted for documents created before.
 */
export async function backfillStarterLimits(
  db: Database,
  options: { recompute?: boolean } = {}
): Promise<{ entitlementsInserted: number; orgsRecomputed: number }> {
  let entitlementsInserted = 0
  for (const def of SYSTEM_PLANS) {
    const [row] = await db
      .select({ id: plans.id, metadata: plans.metadata })
      .from(plans)
      .where(eq(plans.code, def.code))
    if (!row) continue
    const done = new Set(
      (row.metadata as { limitBackfill?: string[] }).limitBackfill ?? []
    )
    const todo = [...STARTER_LIMITS, ...ATTACHMENT_STARTER_LIMITS].filter(
      (l) => l.plan === def.code && !done.has(l.key)
    )
    if (todo.length === 0) continue
    const [version] = await db
      .select({ id: planVersions.id })
      .from(planVersions)
      .where(
        and(
          eq(planVersions.planId, row.id),
          eq(planVersions.status, "published")
        )
      )
    if (!version) continue
    const added = await db
      .insert(planEntitlements)
      .values(
        todo.map((l) => ({
          planVersionId: version.id,
          key: l.key,
          kind: "limit" as const,
          value: l.value,
        }))
      )
      .onConflictDoNothing({
        target: [planEntitlements.planVersionId, planEntitlements.key],
      })
      .returning({ id: planEntitlements.id })
    entitlementsInserted += added.length
    await db
      .update(plans)
      .set({
        metadata: {
          ...row.metadata,
          limitBackfill: [...done, ...todo.map((l) => l.key)],
        },
      })
      .where(eq(plans.id, row.id))
  }
  let orgsRecomputed = 0
  if (entitlementsInserted > 0 && options.recompute !== false) {
    const orgs = await db.select({ id: organizations.id }).from(organizations)
    for (const o of orgs) {
      await recomputeEntitlements(db, o.id, { cause: "plan_backfill" })
      orgsRecomputed += 1
    }
  }
  return { entitlementsInserted, orgsRecomputed }
}
