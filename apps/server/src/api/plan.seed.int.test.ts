import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, inArray, isNull, or } from "drizzle-orm"
import {
  planStarterModuleGrants,
  SUBSCRIPTION_LIVE_STATUSES,
  SYSTEM_PLANS,
  systemPlanEntitlements,
} from "@avuny/contracts/entitlement"
import {
  organizationActivityLogs,
  organizationEntitlements,
  organizationFeatures,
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
import { recomputeEntitlements } from "@avuny/entitlements"
import {
  createTestApp,
  createUserWithOrganization,
  type TestApp,
} from "./test-support/index.js"
import { seedStage } from "./test-support/seed-stage.js"
import {
  backfillDefaultPlan,
  backfillStarterFeatures,
  backfillStarterModules,
  organizationsOnPlanVersions,
  syncSystemPlans,
} from "./plan.seed.js"

describe("syncSystemPlans (real database)", () => {
  let db: typeof import("./db.js").db
  let app: TestApp["app"]
  beforeAll(async () => {
    app = (await createTestApp()).app
    db = (await import("./db.js")).db
  })

  const modulesOf = async (code: string) => {
    const [plan] = await db.select().from(plans).where(eq(plans.code, code))
    const [version] = plan
      ? await db
          .select()
          .from(planVersions)
          .where(
            and(
              eq(planVersions.planId, plan.id),
              eq(planVersions.status, "published")
            )
          )
      : []
    const rows = version
      ? await db
          .select()
          .from(planEntitlements)
          .where(eq(planEntitlements.planVersionId, version.id))
      : []
    return { plan, version, rows }
  }

  /** The `plan_backfill` recomputes an organization has, which is what a seed sweep leaves behind. */
  const recomputesOf = async (orgId: string) =>
    db
      .select({ id: organizationActivityLogs.id })
      .from(organizationActivityLogs)
      .where(
        and(
          eq(organizationActivityLogs.orgId, orgId),
          eq(organizationActivityLogs.action, "entitlement.recomputed"),
          sql`${organizationActivityLogs.metadata} ->> 'cause' = 'plan_backfill'`
        )
      )

  /**
   * A connection or a transaction on it. The flag these helpers change is one global row that every
   * organization in the database resolves through, so a test that changes it runs on a transaction
   * and rolls it back: a committed window would let a parallel file in this shard create an
   * organization with no plan at all (#1217).
   */
  type Handle = Database | Tx
  const q = (h: Handle) => h as Database

  /** Runs `fn` on a transaction and rolls it back, so a global row change never leaves this file. */
  const withRollback = async (fn: (tx: Tx) => Promise<void>) => {
    const sentinel = new Error("rollback")
    try {
      await db.transaction(async (tx) => {
        await fn(tx)
        throw sentinel
      })
    } catch (err) {
      if (err !== sentinel) throw err
    }
  }

  /** Plans that carry `metadata.defaultForNewOrgs`, as the recompute reads it. */
  const flaggedPlans = async (h: Handle = db) => {
    const all = await q(h).select().from(plans)
    return all
      .filter(
        (p) =>
          (p.metadata as { defaultForNewOrgs?: boolean }).defaultForNewOrgs ===
          true
      )
      .map((p) => p.code)
      .sort()
  }

  const clearDefaultFlag = (h: Handle = db) =>
    q(h)
      .update(plans)
      .set({ metadata: sql`${plans.metadata} - 'defaultForNewOrgs'` })

  const flagPlan = (code: string, h: Handle = db) =>
    q(h)
      .update(plans)
      .set({
        metadata: sql`${plans.metadata} || '{"defaultForNewOrgs": true}'::jsonb`,
      })
      .where(eq(plans.code, code))

  it("creates the four system plans with their module entitlements", async () => {
    for (const def of SYSTEM_PLANS) {
      const { plan, version, rows } = await modulesOf(def.code)
      expect(version?.version).toBe(1)
      expect(plan?.isPublic).toBe(def.isPublic)
      expect(plan?.isPurchasable).toBe(def.isPurchasable)
      expect(plan?.trialDays).toBe(def.trialDays)
      const expected = systemPlanEntitlements(def)
      expect(
        rows
          .filter((r) => r.key.startsWith("module."))
          .map((r) => [r.key, r.value])
          .sort()
      ).toEqual(expected.map((e) => [e.key, e.value]).sort())
    }
  })

  // #1096: no free tier (owner decision 2026-12-08, plan SPEC 5.4). The row is retired in place, so a
  // database the seed creates has it hidden from plan selection and unpurchasable, while the row, its
  // published version and its entitlements stay for the subscriptions and invoices that point at it.
  it("seeds the free plan retired in place: hidden, unpurchasable, still resolvable (#1096)", async () => {
    const { plan, version, rows } = await modulesOf("free")
    expect(plan?.isPublic).toBe(false)
    expect(plan?.isPurchasable).toBe(false)
    expect(version?.status).toBe("published")
    expect(rows.length).toBeGreaterThan(0)
  })

  // The other half of that statement, and the reason the retirement on an existing database is a data
  // migration rather than a seed change: the seed is insert-only by design, so a `free` row a database
  // already has public stays exactly as it is. This case pins that so nobody assumes the seed retires it.
  it("does not retire a free row an existing database already has public (#1096)", async () => {
    const { plan } = await modulesOf("free")
    await db
      .update(plans)
      .set({ isPublic: true, isPurchasable: false })
      .where(eq(plans.id, plan!.id))
    const summary = await syncSystemPlans(db)
    expect(summary).toEqual({ plansCreated: 0, entitlementsInserted: 0 })
    expect((await modulesOf("free")).plan?.isPublic).toBe(true)
    // restore for the rest of this file's database
    await db
      .update(plans)
      .set({ isPublic: false })
      .where(eq(plans.id, plan!.id))
  })

  it("is idempotent and does not overwrite admin edits on non-legacy plans", async () => {
    const { plan, rows } = await modulesOf("free")
    const sales = rows.find((r) => r.key === "module.sales")!
    await db
      .update(planEntitlements)
      .set({ value: true })
      .where(eq(planEntitlements.id, sales.id))
    await db
      .update(plans)
      .set({ name: "Free (edited)" })
      .where(eq(plans.id, plan!.id))
    const summary = await syncSystemPlans(db)
    expect(summary).toEqual({ plansCreated: 0, entitlementsInserted: 0 })
    const after = await modulesOf("free")
    expect(after.plan?.name).toBe("Free (edited)")
    expect(after.rows.find((r) => r.key === "module.sales")?.value).toBe(true)
  })

  it("does not touch legacy either: admins own every plan after the first insert", async () => {
    const { rows } = await modulesOf("legacy")
    const row = rows.find((r) => r.key === "module.assembly")!
    await db.delete(planEntitlements).where(eq(planEntitlements.id, row.id))
    const summary = await syncSystemPlans(db)
    expect(summary).toEqual({ plansCreated: 0, entitlementsInserted: 0 })
    expect(
      (await modulesOf("legacy")).rows.find((r) => r.key === "module.assembly")
    ).toBeUndefined()
    // restore for other tests in this file's database
    const { version } = await modulesOf("legacy")
    await db.insert(planEntitlements).values({
      planVersionId: version!.id,
      key: "module.assembly",
      kind: "module",
      value: true,
    })
  })

  it("flags exactly one starter default plan for new organizations", async () => {
    const all = await db.select().from(plans)
    const flagged = all.filter(
      (p) => (p.metadata as { defaultForNewOrgs?: boolean }).defaultForNewOrgs
    )
    expect(flagged.map((p) => p.code)).toEqual(["free"])
  })

  // Each seed call is wrapped in `seedStage` (#1031): the vitest timeout says only that the test
  // took 30 s, so a slow run now names the stage that was slow instead of leaving the next person
  // to work out whether the database, a lock or the seed itself was the problem.
  it("backfills starter features once and does not re-add one an admin removed", async () => {
    await seedStage("syncSystemPlans", () => syncSystemPlans(db))
    await seedStage("backfillStarterFeatures (first call)", () =>
      backfillStarterFeatures(db, { recompute: false })
    )
    const key = "feature.multi_unit"
    const free = await modulesOf("free")
    expect(free.rows.find((r) => r.key === key)?.value).toBe(true)

    await db
      .delete(planEntitlements)
      .where(
        and(
          eq(planEntitlements.planVersionId, free.version!.id),
          eq(planEntitlements.key, key)
        )
      )
    const again = await seedStage("backfillStarterFeatures (second call)", () =>
      backfillStarterFeatures(db)
    )
    expect(again.entitlementsInserted).toBe(0)
    expect(
      (await modulesOf("free")).rows.find((r) => r.key === key)
    ).toBeUndefined()
  })

  // The review ask on #1031 (011, head 4352038): the switch-only branch had no test at all. One
  // organization gets a second physical warehouse, so the seed's multi-warehouse switch insert has
  // exactly one row to add. The recompute that insert triggers has to reach that organization and
  // leave the other one alone, or an organization silently keeps entitlements from before its
  // second warehouse existed and no test would notice.
  it("recomputes the organizations a multi-warehouse switch insert touched, and only those (#1031)", async () => {
    await seedStage("syncSystemPlans", () => syncSystemPlans(db))
    // Settle the plan side first, so the call under test is the switch-only path: with nothing left
    // to insert on the plans, the switch insert is the only thing that can ask for a recompute.
    await seedStage("backfillStarterFeatures (plan side)", () =>
      backfillStarterFeatures(db, { recompute: false })
    )

    const { org: twoWarehouses } = await createUserWithOrganization(app)
    const { org: oneWarehouse } = await createUserWithOrganization(app)
    // Both organizations go on Pro: multi-warehouse is entitled there and off until the owner
    // switches it on, so the switch insert is a real change to the snapshot and the recompute it
    // triggers leaves the audit row this test asserts on.
    const [pro] = await db.select().from(plans).where(eq(plans.code, "pro"))
    for (const org of [twoWarehouses, oneWarehouse]) {
      // Creation now subscribes every organisation on the shipped default (#1736), and one live
      // subscription per organisation is a database invariant, so this test replaces it.
      await db.delete(subscriptions).where(eq(subscriptions.orgId, org.id))
      await db
        .insert(subscriptions)
        .values({ orgId: org.id, planId: pro!.id, status: "active" })
      await seedStage("recomputeEntitlements (test setup)", () =>
        recomputeEntitlements(db, org.id, { cause: "test_setup" })
      )
    }
    // A new organization is seeded with one physical non-system warehouse ("WH"), so only the first
    // organization needs a second one to enter the switch path.
    await db.insert(warehouses).values({
      orgId: twoWarehouses.id,
      code: "WH2",
      name: "Second warehouse",
      type: "physical",
    })

    const summary = await seedStage("backfillStarterFeatures (switch only)", () =>
      backfillStarterFeatures(db)
    )
    expect(summary.entitlementsInserted).toBe(0)

    const switchesOf = async (orgId: string) =>
      db
        .select({ enabled: organizationFeatures.enabled })
        .from(organizationFeatures)
        .where(
          and(
            eq(organizationFeatures.orgId, orgId),
            eq(organizationFeatures.featureKey, "feature.multi_warehouse")
          )
        )
    expect(await switchesOf(twoWarehouses.id)).toEqual([{ enabled: true }])
    expect(await switchesOf(oneWarehouse.id)).toEqual([])

    // The audit row is what a recompute writes, so this is the assertion that the recompute reached
    // one organization and not the other. `orgsRecomputed` is not pinned exactly because the
    // integration database is shared: another organization could take the same path in this call.
    expect(await recomputesOf(twoWarehouses.id)).toHaveLength(1)
    expect(await recomputesOf(oneWarehouse.id)).toEqual([])
    expect(summary.orgsRecomputed).toBeGreaterThanOrEqual(1)
  })

  it("backfills CRM and HR into Pro and Max once, never into Free", async () => {
    await seedStage("syncSystemPlans", () => syncSystemPlans(db))
    await seedStage("backfillStarterModules", () =>
      backfillStarterModules(db, { recompute: false })
    )
    for (const code of ["pro", "max"]) {
      const { rows } = await modulesOf(code)
      expect(rows.find((r) => r.key === "module.crm")?.value).toBe(true)
      expect(rows.find((r) => r.key === "module.hr_core")?.value).toBe(true)
    }
    const free = await modulesOf("free")
    expect(free.rows.find((r) => r.key === "module.crm")?.value).not.toBe(true)
    const again = await backfillStarterModules(db)
    expect(again.entitlementsInserted).toBe(0)
  })

  // #1792: every plan lists `tax`, but a plan version seeded before `tax` entered the catalog never
  // received the row, and a missing module key reads as locked - so tax showed Locked on every plan,
  // including Legacy. The backfill now reads each plan's own definition instead of a hand-list.
  it("backfills the modules a plan lists that its version never got, tax included (#1792)", async () => {
    await seedStage("syncSystemPlans", () => syncSystemPlans(db))
    const codes = ["free", "pro", "max", "legacy"]
    for (const code of codes) {
      const { plan, version } = await modulesOf(code)
      // A version from before the key existed: the row is absent, not false.
      await db
        .delete(planEntitlements)
        .where(
          and(
            eq(planEntitlements.planVersionId, version!.id),
            eq(planEntitlements.key, "module.tax")
          )
        )
      // And the plan has never been through this backfill, the way a database from before it has not.
      await db
        .update(plans)
        .set({ metadata: sql`${plans.metadata} - 'moduleBackfill'` })
        .where(eq(plans.id, plan!.id))
    }

    const summary = await seedStage("backfillStarterModules (#1792)", () =>
      backfillStarterModules(db, { recompute: false })
    )
    expect(summary.entitlementsInserted).toBeGreaterThanOrEqual(codes.length)
    for (const code of codes) {
      const { rows } = await modulesOf(code)
      expect(rows.find((r) => r.key === "module.tax")?.value, code).toBe(true)
    }

    // Once, not on every deploy: the second run has nothing left to insert.
    const again = await backfillStarterModules(db)
    expect(again.entitlementsInserted).toBe(0)
  })

  // #1053: the module and limit backfills swept every organization in the database, so a starter key
  // added to one plan took a row lock on every organization inside a deploy. The sweep now follows
  // the plan versions that received rows: the organizations on those plans, and only those.
  it("recomputes only the organizations on the plan a starter key was added to (#1053)", async () => {
    await seedStage("syncSystemPlans", () => syncSystemPlans(db))
    // Settle every plan first, so the call under test has work for exactly one of them.
    await seedStage("backfillStarterModules (settle)", () =>
      backfillStarterModules(db, { recompute: false })
    )

    const { org: onFree } = await createUserWithOrganization(app)
    const { org: onPro } = await createUserWithOrganization(app)
    const { org: onPending } = await createUserWithOrganization(app)
    const [pro] = await db.select().from(plans).where(eq(plans.code, "pro"))
    const [free] = await db.select().from(plans).where(eq(plans.code, "free"))
    const [proVersion] = await db
      .select({ id: planVersions.id })
      .from(planVersions)
      .where(
        and(
          eq(planVersions.planId, pro!.id),
          eq(planVersions.status, "published")
        )
      )
    // A new organization starts on Pro since #1919, so the organization this test keeps out of the
    // sweep has no live subscription at all: since #1736 that resolves no plan entitlements, which is
    // the case the scoping rule exists for (#1869). Left as created, every organization would see
    // pro's published version and the assertion below would have nothing left to exclude.
    await db.delete(subscriptions).where(eq(subscriptions.orgId, onFree.id))
    // Creation now subscribes every organisation on the shipped default (#1736), and one live
    // subscription per organisation is a database invariant, so this test replaces it.
    await db.delete(subscriptions).where(eq(subscriptions.orgId, onPro.id))
    await db
      .insert(subscriptions)
      .values({ orgId: onPro.id, planId: pro!.id, status: "active" })
    // A subscription that keeps the Free version and already carries pro's as the pending one: the
    // resolver merges a pending version's rows in generously, so a starter key added there reaches
    // this organization on its next recompute and the selector has to include it.
    const [freeVersion] = await db
      .select({ id: planVersions.id })
      .from(planVersions)
      .where(
        and(
          eq(planVersions.planId, free!.id),
          eq(planVersions.status, "published")
        )
      )
    // Creation now subscribes every organisation on the shipped default (#1736), and one live
    // subscription per organisation is a database invariant, so this test replaces it.
    await db.delete(subscriptions).where(eq(subscriptions.orgId, onPending.id))
    await db.insert(subscriptions).values({
      orgId: onPending.id,
      planId: free!.id,
      planVersionId: freeVersion!.id,
      pendingPlanVersionId: proVersion!.id,
      status: "active",
    })

    // Take pro's starter modules back out and recompute the pro organization, so putting them back
    // is a real change to its snapshot and the recompute that follows leaves an audit row.
    await db.delete(planEntitlements).where(
      and(
        eq(planEntitlements.planVersionId, proVersion!.id),
        inArray(
          planEntitlements.key,
          planStarterModuleGrants(
            SYSTEM_PLANS.find((p) => p.code === "pro")!
          ).map((m) => m.key)
        )
      )
    )
    await seedStage("recomputeEntitlements (test setup)", () =>
      recomputeEntitlements(db, onPro.id, { cause: "test_setup" })
    )
    await db
      .update(plans)
      .set({ metadata: sql`${plans.metadata} - 'moduleBackfill'` })
      .where(eq(plans.id, pro!.id))

    // The organizations that can see pro's published version, by the rule the recompute uses: a
    // pinned version, or an unpinned subscription on the plan whose published version it is.
    const onProVersion = await db
      .selectDistinct({ id: subscriptions.orgId })
      .from(subscriptions)
      .where(
        and(
          inArray(subscriptions.status, [...SUBSCRIPTION_LIVE_STATUSES]),
          or(
            eq(subscriptions.planVersionId, proVersion!.id),
            eq(subscriptions.pendingPlanVersionId, proVersion!.id),
            and(
              isNull(subscriptions.planVersionId),
              eq(subscriptions.planId, pro!.id)
            )
          )
        )
      )
    const [orgCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(organizations)
    // count(*) always returns a row; failing here says the query broke rather than casting it away.
    if (!orgCount) throw new Error("count(*) over organizations returned no row")

    const summary = await seedStage("backfillStarterModules (pro only)", () =>
      backfillStarterModules(db)
    )
    expect(summary.entitlementsInserted).toBeGreaterThan(0)
    // The exact count depends on which plan versions the backfill touched, and since #1792 that is
    // every plan that lists a module its version never got - not only the plans a CRM/HR starter key
    // reaches. So the assertion is the property this test is about rather than arithmetic over one
    // plan: everything on pro's version is recomputed, an organization with no live subscription is
    // not, and the sweep is not the whole table.
    expect(summary.orgsRecomputed).toBeGreaterThanOrEqual(onProVersion.length)
    // The whole table is what the unscoped sweep returned, so this is the assertion it fails.
    expect(summary.orgsRecomputed).toBeLessThan(orgCount.count)
    expect(await recomputesOf(onPro.id)).toHaveLength(1)
    expect(await recomputesOf(onPending.id)).toHaveLength(1)
    expect(await recomputesOf(onFree.id)).toEqual([])
  })

  // #1869: the helper used to add every organization with no live subscription whenever the
  // default plan's published version was in the set, on the pre-#1736 rule that such an
  // organization resolves through the default plan. The resolver no longer does that — no live
  // subscription means no plan entitlements, core only — so the helper must leave those
  // organizations out, or a backfill touching the default plan recomputes exactly the
  // organizations it grants nothing to and strips their snapshots to core. This pins the pair:
  // the set the helper returns for the default plan's published version, and the resolution a
  // recompute produces for an organization outside it.
  it("does not reach organizations with no live subscription when the default plan changes (#1869)", async () => {
    await seedStage("syncSystemPlans", () => syncSystemPlans(db))
    const { org: subscribed } = await createUserWithOrganization(app)
    const { org: noSubscription } = await createUserWithOrganization(app)
    const { org: canceled } = await createUserWithOrganization(app)
    const free = await modulesOf("free")
    if (!free.plan || !free.version) throw new Error("free plan not seeded")
    // Creation subscribes every organisation on the shipped default (#1736), and one live
    // subscription per organisation is a database invariant, so each case replaces it: an
    // unpinned live subscription on free (the positive control), no subscription row at all,
    // and a subscription row that exists but is not live.
    await db.delete(subscriptions).where(eq(subscriptions.orgId, subscribed.id))
    await db
      .insert(subscriptions)
      .values({ orgId: subscribed.id, planId: free.plan.id, status: "active" })
    await db
      .delete(subscriptions)
      .where(eq(subscriptions.orgId, noSubscription.id))
    await db.delete(subscriptions).where(eq(subscriptions.orgId, canceled.id))
    await db.insert(subscriptions).values({
      orgId: canceled.id,
      planId: free.plan.id,
      status: "canceled",
    })

    const affected = await organizationsOnPlanVersions(db, [free.version.id])
    expect(affected).toContain(subscribed.id)
    expect(affected).not.toContain(noSubscription.id)
    expect(affected).not.toContain(canceled.id)

    // The other half of the pair: recomputing the excluded organization resolves core only —
    // the Free plan's modules (inventory, tax) are not enabled — which is why including it in
    // a default-plan backfill set would strip it rather than grant it anything.
    const result = await recomputeEntitlements(db, noSubscription.id, {
      cause: "test_1869",
    })
    expect(result.snapshot.modules.inventory?.state).not.toBe("enabled")
    expect(result.snapshot.modules.tax?.state).not.toBe("enabled")
  })

  it("restores the default plan flag when no plan carries it (#1039)", async () => {
    await withRollback(async (tx) => {
      await clearDefaultFlag(tx)
      // An old timestamp, so the assertion below proves the repair moves it rather than reading
      // whatever the row happened to carry.
      await tx
        .update(plans)
        .set({ updatedAt: new Date("2020-01-01T00:00:00Z") })
        .where(eq(plans.code, "free"))
      expect(await flaggedPlans(tx)).toEqual([])

      expect(await backfillDefaultPlan(tx)).toEqual({ repaired: "free" })
      expect(await flaggedPlans(tx)).toEqual(["free"])
      const [repaired] = await tx
        .select()
        .from(plans)
        .where(eq(plans.code, "free"))
      expect(repaired!.updatedAt.getTime()).toBeGreaterThan(
        Date.parse("2021-01-01T00:00:00Z")
      )

      // Idempotent: the next deploy finds the flag and changes nothing.
      expect(await backfillDefaultPlan(tx)).toEqual({ repaired: null })
      expect(await flaggedPlans(tx)).toEqual(["free"])
    })
  })

  it("does not move a default an admin set on another plan (#1039)", async () => {
    await withRollback(async (tx) => {
      await clearDefaultFlag(tx)
      await flagPlan("pro", tx)
      expect(await flaggedPlans(tx)).toEqual(["pro"])

      expect(await backfillDefaultPlan(tx)).toEqual({ repaired: null })
      expect(await flaggedPlans(tx)).toEqual(["pro"])
    })
    // The rollback above is what puts the catalog default back, so the rest of the suite is
    // untouched; this reads it back from the pool to prove it.
    expect(await flaggedPlans()).toEqual(["free"])
  })

  // A parallel file in this shard creates organizations while this file clears the global default
  // plan flag. If that clear is committed, an organization created inside the window resolves with
  // no plan at all, its snapshot is stored with no limits, and its first purchase order is refused
  // with PURCHASE_ORDER_LIMIT_REACHED (#1217). The API reads on its own connection, so the test
  // reads the stored snapshot from the pool rather than through the mutation.
  it("keeps the default plan visible to a second connection while the flag is cleared (#1217)", async () => {
    await withRollback(async (tx) => {
      await clearDefaultFlag(tx)
      expect(await flaggedPlans(tx)).toEqual([])
      // The API reads on its own connection, which is exactly the case that broke: it must still
      // resolve the default plan while this transaction has the flag cleared.
      const { org } = await createUserWithOrganization(app)
      const [row] = await db
        .select({ resolved: organizationEntitlements.resolved })
        .from(organizationEntitlements)
        .where(eq(organizationEntitlements.orgId, org.id))
      const limits =
        (row?.resolved as { limits?: Record<string, number> } | undefined)
          ?.limits ?? {}
      expect(
        limits["limit.purchase_orders_per_month"],
        "an organization created while the flag is cleared is stored with no purchase-order limit, so its first purchase order is refused"
      ).toBeGreaterThan(0)
    })
  })
})
