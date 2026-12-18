import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, sql } from "drizzle-orm"
import { PRODUCT_MODULES, PRODUCT_MODULE_KEYS } from "@avuny/contracts/modules"
import {
  createDraft,
  createEntitlementPort,
  previewPlanChange,
  publishDraft,
  setDraftEntries,
  startSubscription,
  transitionSubscription,
} from "@avuny/entitlements"
import {
  organizationActivityLogs,
  organizationEntitlements,
  organizations,
  plans,
  subscriptions,
} from "@avuny/db"
import {
  createOrganization,
  createTestApp,
  createUserWithOrganization,
  type TestUser,
} from "./test-support/index.js"

const moduleDependsOn = Object.fromEntries(
  PRODUCT_MODULE_KEYS.filter((k) => PRODUCT_MODULES[k].switchable).map((k) => [
    `module.${k}`,
    PRODUCT_MODULES[k].dependsOn
      .filter((d) => d !== "core")
      .map((d) => `module.${d}`),
  ])
)

// The non-trial rollback case below asserts a real ROLLBACK, so it needs real transactions: it
// runs only when LOCAL_NEON_WS_PORT points at the wsproxy service (CI sets it; see docs/TESTING.md).
const realTx = Boolean(process.env.LOCAL_NEON_WS_PORT)

/**
 * S5-02: one trial per organization (R21) and the plan change preview (R17), for an organisation
 * that has **no subscription row**.
 *
 * That state is no longer what creation produces - since #1736 a new organisation is subscribed on
 * the shipped default as it is created - but it is still a real state, and the one this suite
 * exists for: the organisations that existed before that change, a backfilled organisation, or one
 * whose subscription row was lost. Under the fail-closed rule it is also the state an organisation
 * is locked in, so subscribing it by hand is the recovery path that turns a locked organisation back
 * into a working one. The suite builds that state explicitly with `bareOrg` instead of assuming it.
 */
describe("subscription start for an organisation with none (real database)", () => {
  let db: typeof import("./db.js").db
  let orgId: string
  let ownerUser: TestUser
  let appRef: Awaited<ReturnType<typeof createTestApp>>
  let proId: string
  let freeId: string

  const makePlan = async (
    code: string,
    trialDays: number,
    modules: string[]
  ) => {
    const [p] = await db
      .insert(plans)
      .values({
        code: `${code}_${Date.now()}`,
        name: code,
        tier: 1,
        isPublic: false,
        isPurchasable: false,
        trialDays,
      })
      .returning()
    await createDraft(db, p!.id)
    await setDraftEntries(
      db,
      p!.id,
      modules.map((key) => ({ key, value: true }))
    )
    await publishDraft(db, p!.id, { moduleDependsOn })
    return p!.id
  }

  /**
   * The state this suite needs - an organisation with no subscription row - is no longer what
   * creation produces (#1736 subscribes every new organisation on the shipped default), but it is
   * still the state of the organisations that predate that change and of one whose subscription row
   * was lost. Creation also made one live subscription, and one live subscription per organisation
   * is a database invariant, so it has to be cleared or the start answers ALREADY_SUBSCRIBED and the
   * test measures nothing. `trialUsedAt` is cleared with it, because the creation path consumes the
   * organisation's one trial (#204 item 3) and these tests are about a trial not yet used.
   */
  const bareOrg = async (id: string) => {
    await db.delete(subscriptions).where(eq(subscriptions.orgId, id))
    await db
      .update(organizations)
      .set({ trialUsedAt: null })
      .where(eq(organizations.id, id))
    // Creation also logged the recompute its subscription caused. The suite asserts what a start
    // writes, so the creation-time row has to go with the subscription it belongs to, or a test
    // that expects "no subscription_created row yet" reads the creation's own row (#1179).
    await db
      .delete(organizationActivityLogs)
      .where(
        and(
          eq(organizationActivityLogs.orgId, id),
          eq(organizationActivityLogs.action, "entitlement.recomputed"),
          sql`${organizationActivityLogs.metadata}->>'cause' = 'subscription_created'`
        )
      )
    return id
  }

  beforeAll(async () => {
    const app = await createTestApp()
    db = (await import("./db.js")).db
    appRef = app
    const made = await createUserWithOrganization(app.app)
    orgId = await bareOrg(made.org.id)
    ownerUser = made.owner
    proId = await makePlan("pro", 14, ["module.inventory", "module.purchasing"])
    freeId = await makePlan("free", 0, ["module.inventory"])
  })

  it("starts a trial once, then not again", async () => {
    const now = new Date("2026-11-01T00:00:00Z")
    const r = await startSubscription(db, { orgId, planId: proId, now })
    expect(r).toMatchObject({ ok: true, status: "trialing" })
    expect(r.ok && r.trialEndsAt).toEqual(new Date("2026-11-15T00:00:00Z"))
    const [org] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.id, orgId))
    expect(org!.trialUsedAt).toEqual(now)

    expect(
      await startSubscription(db, { orgId, planId: proId, now })
    ).toMatchObject({
      ok: false,
      code: "ALREADY_SUBSCRIBED",
    })
    if (r.ok)
      await transitionSubscription(db, r.subscriptionId, {
        type: "trial_ended",
        at: new Date("2026-11-15T00:00:00Z"),
      })
    const again = await startSubscription(db, {
      orgId,
      planId: proId,
      now: new Date("2026-12-01T00:00:00Z"),
    })
    expect(again).toMatchObject({
      ok: true,
      status: "created",
      trialEndsAt: null,
    })
  })

  it("gives no trial to a second organization of the same owner (Q11), but does to another owner", async () => {
    const second = { id: await bareOrg((await createOrganization(ownerUser)).id) }
    const r = await startSubscription(db, {
      orgId: second.id,
      planId: proId,
      now: new Date("2026-11-02T00:00:00Z"),
    })
    expect(r).toMatchObject({ ok: true, status: "created", trialEndsAt: null })
    const other = await bareOrg((await createUserWithOrganization(appRef.app)).org.id)
    const r2 = await startSubscription(db, {
      orgId: other,
      planId: proId,
      now: new Date("2026-11-02T00:00:00Z"),
    })
    expect(r2).toMatchObject({ ok: true, status: "trialing" })
  })

  it("previews what a move to a smaller plan would lose", async () => {
    const live = await startSubscriptionId()
    const preview = await previewPlanChange(db, live, freeId, orgId)
    expect(preview!.hasLoss).toBe(true)
    expect(preview!.losses.map((c) => c.key)).toEqual(["module.purchasing"])
  })

  async function startSubscriptionId() {
    const { subscriptions } = await import("@avuny/db")
    const [s] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.orgId, orgId))
    const rows = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.orgId, orgId))
    return (rows.find((r) => r.status === "created") ?? s)!.id
  }

  it("takes an organisation from no modules to the plan's modules when it is subscribed (#1736)", async () => {
    // The sequence a backfill or a recovery runs, on the customer side rather than the creation
    // side: fail-closed first (no subscription row, no modules), then subscribed by hand, then the
    // plan's modules are effective. Asserted through the same port the module gate uses, so this is
    // the answer a request would get rather than a row count.
    const other = await bareOrg(
      (await createUserWithOrganization(appRef.app)).org.id
    )
    // Creation also wrote an entitlement snapshot for the plan it assigned, and a stored snapshot is
    // served as-is. Delete it so the next read recomputes from the state that is actually left - no
    // subscription - which is what an organisation that never had one would resolve from.
    await db
      .delete(organizationEntitlements)
      .where(eq(organizationEntitlements.orgId, other))
    const port = createEntitlementPort(db)
    expect(
      (await port.isModuleEffective(other, "inventory")).effective,
      "no subscription row means no modules (#1736)"
    ).toBe(false)
    expect(
      (await port.isModuleEffective(other, "accounting")).effective
    ).toBe(false)

    expect(
      await startSubscription(db, {
        orgId: other,
        planId: proId,
        now: new Date("2026-11-04T00:00:00Z"),
      })
    ).toMatchObject({ ok: true, status: "trialing" })

    expect(
      (await port.isModuleEffective(other, "inventory")).effective,
      "the plan grants inventory"
    ).toBe(true)
    // A module the plan does not grant stays off: the flip is proven by the plan's modules coming
    // on, not by everything coming on. `accounting` is the probe because it is `defaultOn: false`
    // and switchable, so it can only come on if something granted it. (`purchasing` and `hr_core`
    // were both wrong probes: the first is in the plan with its switch off, the second is on by
    // default, and each failed for a reason that had nothing to do with the subscription.)
    expect(
      (await port.isModuleEffective(other, "accounting")).effective,
      "the plan does not grant accounting"
    ).toBe(false)
  })

  it("rejects an unpublished or unknown plan", async () => {
    expect(
      await startSubscription(db, {
        orgId,
        planId: "00000000-0000-4000-8000-000000000000",
      })
    ).toMatchObject({ ok: false, code: "PLAN_NOT_FOUND" })
  })

  it("leaves nothing behind when the start fails halfway on a bare connection (#860)", async () => {
    const other = await bareOrg((await createUserWithOrganization(appRef.app)).org.id)
    const fn = `fail_trial_${other.replaceAll("-", "")}`
    // The trial transition updates the new subscription row. Make that update throw for this
    // organization only, so the failure lands after the insert and before the commit.
    await db.execute(
      sql.raw(
        `CREATE FUNCTION ${fn}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'forced failure'; END $$`
      )
    )
    await db.execute(
      sql.raw(
        `CREATE TRIGGER ${fn} BEFORE UPDATE ON subscriptions FOR EACH ROW WHEN (NEW.org_id = '${other}') EXECUTE FUNCTION ${fn}()`
      )
    )
    try {
      await expect(
        startSubscription(db, {
          orgId: other,
          planId: proId,
          now: new Date("2026-11-03T00:00:00Z"),
        })
      ).rejects.toThrow()
    } finally {
      await db.execute(sql.raw(`DROP TRIGGER ${fn} ON subscriptions`))
      await db.execute(sql.raw(`DROP FUNCTION ${fn}()`))
    }
    const rows = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.orgId, other))
    expect(rows).toEqual([])
    const [org] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.id, other))
    expect(org!.trialUsedAt).toBeNull()
    // And the organization can still start normally afterwards, trial intact.
    expect(
      await startSubscription(db, {
        orgId: other,
        planId: proId,
        now: new Date("2026-11-03T00:00:00Z"),
      })
    ).toMatchObject({ ok: true, status: "trialing" })
  })

  it.skipIf(!realTx)(
    "leaves no entitlement snapshot behind when a non-trial start fails halfway on a bare connection (#1179)",
    async () => {
      const other = await bareOrg((await createUserWithOrganization(appRef.app)).org.id)
      // Organization creation already wrote a snapshot (R8: an organization always has one), so
      // the rollback claim here is "unchanged", not "absent": same version, same resolved
      // snapshot, no subscription_created audit row.
      const snapshotOf = async () => {
        const [row] = await db
          .select()
          .from(organizationEntitlements)
          .where(eq(organizationEntitlements.orgId, other))
        return row
      }
      const startAuditRows = async () =>
        (
          await db
            .select()
            .from(organizationActivityLogs)
            .where(eq(organizationActivityLogs.orgId, other))
        ).filter(
          (r) =>
            r.action === "entitlement.recomputed" &&
            r.metadata.cause === "subscription_created"
        )
      const before = await snapshotOf()
      expect(before).toBeDefined()
      expect(await startAuditRows()).toEqual([])

      const fn = `fail_recompute_${other.replaceAll("-", "")}`
      // The non-trial branch is the only start path that calls recomputeEntitlements, and the
      // last table that writes is organization_activity_logs (the entitlement.recomputed audit
      // row, after the organization_entitlements upsert). Make that insert throw for this
      // organization only, so the failure lands after the subscription insert and after the
      // snapshot write, inside the start unit.
      await db.execute(
        sql.raw(
          `CREATE FUNCTION ${fn}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'forced failure'; END $$`
        )
      )
      await db.execute(
        sql.raw(
          `CREATE TRIGGER ${fn} BEFORE INSERT ON organization_activity_logs FOR EACH ROW WHEN (NEW.org_id = '${other}' AND NEW.action = 'entitlement.recomputed') EXECUTE FUNCTION ${fn}()`
        )
      )
      try {
        await expect(
          startSubscription(db, {
            orgId: other,
            planId: proId,
            allowTrial: false,
            now: new Date("2026-11-03T00:00:00Z"),
          })
        ).rejects.toThrow()
      } finally {
        await db.execute(
          sql.raw(`DROP TRIGGER ${fn} ON organization_activity_logs`)
        )
        await db.execute(sql.raw(`DROP FUNCTION ${fn}()`))
      }
      const rows = await db
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.orgId, other))
      expect(rows).toEqual([])
      const after = await snapshotOf()
      expect(after!.version).toBe(before!.version)
      expect(after!.resolved).toEqual(before!.resolved)
      expect(after!.computedAt).toEqual(before!.computedAt)
      expect(await startAuditRows()).toEqual([])
      const [org] = await db
        .select()
        .from(organizations)
        .where(eq(organizations.id, other))
      expect(org!.trialUsedAt).toBeNull()
      // And the organization can still start normally afterwards, on the non-trial branch: the
      // snapshot version moves and the subscription_created audit row lands, which also proves
      // the trigger sat on a write this start really makes.
      expect(
        await startSubscription(db, {
          orgId: other,
          planId: proId,
          allowTrial: false,
          now: new Date("2026-11-03T00:00:00Z"),
        })
      ).toMatchObject({ ok: true, status: "created", trialEndsAt: null })
      expect((await snapshotOf())!.version).toBeGreaterThan(before!.version)
      expect(await startAuditRows()).toHaveLength(1)
    }
  )
})
