import { ATTACHMENT_STARTER_LIMITS } from "@avuny/contracts/attachment"
import {
  CRM_HR_MODULES,
  planModuleKey,
  STARTER_FEATURES,
  STARTER_LIMITS,
  STARTER_MODULES,
  SUBSCRIPTION_LIVE_STATUSES,
  SYSTEM_PLANS,
  systemPlanEntitlements,
} from "@avuny/contracts/entitlement"
import { recomputeEntitlements } from "@avuny/entitlements"
import {
  and,
  eq,
  inArray,
  organizationFeatures,
  organizationEntitlementOverrides,
  organizations,
  planEntitlements,
  planVersions,
  plans,
  sql,
  subscriptions,
  warehouses,
  type Database,
  type Tx,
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
 * Restore the catalog's default plan when no plan carries it (#1039).
 *
 * `syncSystemPlans` is insert-only, so a plan row seeded before `defaultForNewOrgs` entered the
 * catalog can never acquire the flag by re-seeding. `recomputeEntitlements` then has no default
 * plan to fall back to for an organization with no subscription, so a brand new organization is
 * written with every switchable module locked: the screens are there and every one of them
 * refuses. This is the repair for that class of hole, the same shape as `backfillStarterModules`.
 *
 * Three rules, and the reason for each:
 * - If the flag already sits on the plan the catalog declares, do nothing.
 * - If it sits on another plan that is still public, do nothing. An admin may have moved the
 *   default deliberately, and a deploy must not move it back.
 * - Otherwise - no plan carries it, or the plan carrying it is one the catalog has retired in place
 *   (`isPublic: false`, which is `free` since #1096) - set it on the plan the catalog declares, and
 *   only when that row exists. A retired plan carrying the flag is stale catalog data rather than an
 *   admin's choice: nothing can buy that plan, so a new organization resolving through it lands on a
 *   plan the catalog no longer offers. Moving the flag off it is the repair, and it clears the flag
 *   from the retired row so exactly one plan carries it.
 *
 * Where it runs, and what it leaves behind. `pnpm seed` runs on every deploy, against the
 * production database, before the API is deployed. This is the one statement in that seed that
 * changes plan configuration instead of inserting reference rows: it writes `metadata` and
 * `updated_at` on at most one row, the row it names in its log line, and writes nothing at all
 * when a plan already carries the flag. `updated_at` moves because drizzle's `$onUpdate` sets it
 * on any update through the query builder (`packages/db/src/schema/_helpers.ts`), so the repair
 * can be dated later.
 *
 * Idempotent: a second run finds the flag and returns `repaired: null`.
 */
export async function backfillDefaultPlan(
  // A transaction works too, so a caller that must not publish the repair can roll it back.
  handle: Database | Tx
): Promise<{ repaired: string | null }> {
  // A transaction is a database to every statement below; the cast only settles the union.
  const db = handle as Database
  const [existing] = await db
    .select({ id: plans.id, code: plans.code, isPublic: plans.isPublic })
    .from(plans)
    .where(sql`${plans.metadata}->>'defaultForNewOrgs' = 'true'`)
    .limit(1)
  const declared = SYSTEM_PLANS.find((p) => p.isDefaultForNewOrgs)
  if (!declared) return { repaired: null }
  if (existing) {
    // The catalog's own plan, or a plan an admin moved the default to: leave both alone.
    if (existing.code === declared.code || existing.isPublic)
      return { repaired: null }
  }
  const [row] = await db
    .select({ id: plans.id, metadata: plans.metadata })
    .from(plans)
    .where(eq(plans.code, declared.code))
  if (!row) return { repaired: null }
  await db
    .update(plans)
    .set({
      metadata: {
        ...(row.metadata as Record<string, unknown>),
        defaultForNewOrgs: true,
      },
    })
    .where(eq(plans.id, row.id))
  if (existing) {
    // Exactly one plan carries the flag, so the retired row loses it in the same transaction.
    await db
      .update(plans)
      .set({
        metadata: sql`${plans.metadata} - 'defaultForNewOrgs'`,
      })
      .where(eq(plans.id, existing.id))
    // A silent repair is one nobody can date later when they ask why the default plan changed.
    console.log(
      `default-plan: "${existing.code}" is retired in place but carried metadata.defaultForNewOrgs, so the flag moved to "${declared.code}"`
    )
    return { repaired: declared.code }
  }
  // A silent repair is one nobody can date later when they ask why the default plan changed.
  console.log(
    `default-plan: no plan carried metadata.defaultForNewOrgs, so it was set on "${declared.code}"`
  )
  return { repaired: declared.code }
}

/**
 * The organizations whose entitlements can change when rows are inserted into these plan versions
 * (#1053). An organization resolves through its live subscription's pinned version, else its plan's
 * published version, and an organization with no live subscription resolves through the plan flagged
 * `metadata.defaultForNewOrgs`. A pending version is merged in generously on top of the pinned one,
 * so an organization holding one is affected too. Every other organization cannot see these rows, so
 * recomputing it takes a row lock on it and changes nothing.
 */
export async function organizationsOnPlanVersions(
  db: Database,
  versionIds: readonly string[]
): Promise<string[]> {
  if (versionIds.length === 0) return []
  const ids = [...new Set(versionIds)]
  const versions = await db
    .select({
      id: planVersions.id,
      planId: planVersions.planId,
      status: planVersions.status,
    })
    .from(planVersions)
    .where(inArray(planVersions.id, ids))
  // Plan id -> its published version, but only where that published version is one of ours: a
  // subscription with no pinned version resolves to the published one, and an older version being
  // pinned by somebody does not move it.
  const publishedOf = new Map(
    versions
      .filter((v) => v.status === "published")
      .map((v) => [v.planId, v.id] as const)
  )
  const subscribed = await db
    .select({
      orgId: subscriptions.orgId,
      planId: subscriptions.planId,
      planVersionId: subscriptions.planVersionId,
      pendingPlanVersionId: subscriptions.pendingPlanVersionId,
    })
    .from(subscriptions)
    .where(inArray(subscriptions.status, [...SUBSCRIPTION_LIVE_STATUSES]))
  const affected = new Set<string>()
  const liveSubscribed = new Set<string>()
  for (const sub of subscribed) {
    if (!sub.orgId) continue
    liveSubscribed.add(sub.orgId)
    const pinned = sub.planVersionId !== null && ids.includes(sub.planVersionId)
    const unpinned =
      sub.planVersionId === null &&
      sub.planId !== null &&
      publishedOf.has(sub.planId)
    // A pending version is merged into the resolved rows generously, so an organization whose
    // pending version received rows does see them on its next recompute.
    const pending =
      sub.pendingPlanVersionId !== null &&
      ids.includes(sub.pendingPlanVersionId)
    if (pinned || unpinned || pending) affected.add(sub.orgId)
  }
  // The default plan reaches every organization with no live subscription.
  const [defaultPlan] = await db
    .select({ id: plans.id })
    .from(plans)
    .where(sql`${plans.metadata} ->> 'defaultForNewOrgs' = 'true'`)
    .limit(1)
  if (defaultPlan && publishedOf.has(defaultPlan.id)) {
    const all = await db.select({ id: organizations.id }).from(organizations)
    for (const o of all) {
      if (!liveSubscribed.has(o.id)) affected.add(o.id)
    }
  }
  return [...affected]
}

/**
 * One-time starter backfill of module keys (`STARTER_MODULES`: CRM and HR on Pro and Max) into the
 * published version of each system plan that already exists. Same rules as the feature backfill:
 * tracked per plan in `metadata.moduleBackfill`, insert-only, so an admin who later switches a
 * module off on a plan does not get it back. Snapshots are recomputed when something was added.
 */
export async function backfillStarterModules(
  db: Database,
  options: { recompute?: boolean } = {}
): Promise<{ entitlementsInserted: number; orgsRecomputed: number }> {
  let entitlementsInserted = 0
  const affectedVersions: string[] = []
  for (const def of SYSTEM_PLANS) {
    const [row] = await db
      .select({ id: plans.id, metadata: plans.metadata })
      .from(plans)
      .where(eq(plans.code, def.code))
    if (!row) continue
    const done = new Set(
      (row.metadata as { moduleBackfill?: string[] }).moduleBackfill ?? []
    )
    const todo = STARTER_MODULES.filter(
      (m) => !done.has(m.key) && m.plans.includes(def.code)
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
        todo.map((m) => ({
          planVersionId: version.id,
          key: m.key,
          kind: "module" as const,
          value: m.value,
        }))
      )
      .onConflictDoNothing({
        target: [planEntitlements.planVersionId, planEntitlements.key],
      })
      .returning({ id: planEntitlements.id })
    entitlementsInserted += added.length
    if (added.length > 0) {
      affectedVersions.push(version.id)
    }
    await db
      .update(plans)
      .set({
        metadata: {
          ...row.metadata,
          moduleBackfill: [...done, ...todo.map((m) => m.key)],
        },
      })
      .where(eq(plans.id, row.id))
  }
  let orgsRecomputed = 0
  if (entitlementsInserted > 0 && options.recompute !== false) {
    // Only the organizations on the plan versions that received rows (#1053). Sweeping every
    // organization made a deploy's seed cost grow with the organization count, for rows that only
    // organizations on those plans can see.
    for (const orgId of await organizationsOnPlanVersions(
      db,
      affectedVersions
    )) {
      await recomputeEntitlements(db, orgId, { cause: "plan_backfill" })
      orgsRecomputed += 1
    }
  }
  return { entitlementsInserted, orgsRecomputed }
}

/**
 * Development only: makes CRM and HR reachable for every organization in a development database, so
 * the sidebar shows them after migrate and seed. Plans are untouched. Two steps: an entitlement
 * override (CRM and HR are not on the Free plan, which is what a new organization gets), then a
 * recompute of every organization, because the stored snapshot is what the sidebar reads and an
 * existing row would otherwise keep the modules off after the catalog default changed (#949).
 * Does nothing unless `NODE_ENV` is `development`, so a deploy seed never grants anything.
 */
export async function seedDevCrmHr(
  db: Database,
  env: { NODE_ENV?: string } = process.env
): Promise<{ overridesInserted: number; orgsRecomputed: number }> {
  if (env.NODE_ENV !== "development")
    return { overridesInserted: 0, orgsRecomputed: 0 }
  const orgs = await db.select({ id: organizations.id }).from(organizations)
  let overridesInserted = 0
  let orgsRecomputed = 0
  for (const o of orgs) {
    const added = await db
      .insert(organizationEntitlementOverrides)
      .values(
        CRM_HR_MODULES.map((m) => ({
          orgId: o.id,
          key: planModuleKey(m),
          kind: "module" as const,
          value: true,
          reason: "Dev seed: CRM and HR on for development",
        }))
      )
      .onConflictDoNothing()
      .returning({ id: organizationEntitlementOverrides.id })
    overridesInserted += added.length
    await recomputeEntitlements(db, o.id, { cause: "dev_seed" })
    orgsRecomputed += 1
  }
  return { overridesInserted, orgsRecomputed }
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
  const affectedVersions: string[] = []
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
    if (added.length > 0) {
      affectedVersions.push(version.id)
    }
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
  let switchOrgs: string[] = []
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
    switchOrgs = added.map((a) => a.orgId)
  }
  let orgsRecomputed = 0
  if (
    (entitlementsInserted > 0 || switchOrgs.length > 0) &&
    options.recompute !== false
  ) {
    // Only the organizations this change actually touches (#1031, #1053). A plan-entitlement insert
    // reaches the organizations on the plan versions that received rows; a multi-warehouse switch
    // insert touches exactly the organizations whose switch row was added. Both can happen in one
    // call and an organization can be in both sets, so they are unioned rather than chosen between.
    const orgIds = new Set(switchOrgs)
    for (const orgId of await organizationsOnPlanVersions(
      db,
      affectedVersions
    )) {
      orgIds.add(orgId)
    }
    for (const orgId of orgIds) {
      await recomputeEntitlements(db, orgId, { cause: "plan_backfill" })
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
  const affectedVersions: string[] = []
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
    if (added.length > 0) {
      affectedVersions.push(version.id)
    }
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
    // Only the organizations on the plan versions that received rows (#1053). Sweeping every
    // organization made a deploy's seed cost grow with the organization count, for rows that only
    // organizations on those plans can see.
    for (const orgId of await organizationsOnPlanVersions(
      db,
      affectedVersions
    )) {
      await recomputeEntitlements(db, orgId, { cause: "plan_backfill" })
      orgsRecomputed += 1
    }
  }
  return { entitlementsInserted, orgsRecomputed }
}
