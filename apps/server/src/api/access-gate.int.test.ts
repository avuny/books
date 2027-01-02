import { beforeAll, describe, expect, it } from "vitest"
import { count, eq } from "drizzle-orm"
import {
  getEntitlementSnapshot,
  runLifecycleSweep,
} from "@avuny/entitlements"
import {
  organizationEntitlements,
  parties,
  plans,
  subscriptions,
} from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  type TestApp,
} from "./test-support/index.js"

const day = (n: number) => new Date(Date.UTC(2026, 10, n))

/**
 * #1087 / story #1094 against the real app and database: a lapsed trial swept to
 * `restricted` refuses writes with the typed error while list, detail and the real
 * sync export keep working, and nothing is deleted. The owner is full-control, so a
 * refusal cannot be explained by a missing permission.
 */
describe("access gate (real database)", () => {
  let t: TestApp
  let db: typeof import("./db.js").db

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("./db.js")).db
  })

  it("restricted org: write refused, list/detail/export open, rows intact", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const base = `/party/organizations/${org.id}/parties`
    const party = {
      partyType: "ORGANIZATION",
      displayName: "Before Expiry Co",
      roles: ["CUSTOMER"],
    }

    // Full access first: the same create the restricted state will refuse.
    const created = expectOk(
      await owner.api.post<{ id: string }>(base, { json: party }),
      201
    )
    const partyCount = async () =>
      (
        await db
          .select({ n: count() })
          .from(parties)
          .where(eq(parties.orgId, org.id))
      )[0]!.n
    const before = await partyCount()
    expect(before).toBeGreaterThanOrEqual(1)

    // Lapse the trial and sweep it into the restricted state.
    const [plan] = await db
      .insert(plans)
      .values({
        code: `access_gate_${Date.now()}`,
        name: "Access gate",
        tier: 1,
        isPublic: false,
        isPurchasable: false,
      })
      .returning()
    // Creation now subscribes every organisation on the shipped default (#1736), and one live
    // subscription per organisation is a database invariant, so this test replaces it.
    await db.delete(subscriptions).where(eq(subscriptions.orgId, org.id))
    await db.insert(subscriptions).values({
      orgId: org.id,
      planId: plan!.id,
      status: "trialing",
      trialEndsAt: day(10),
    })
    const sweep = await runLifecycleSweep(db, day(15))
    expect(sweep.errors).toEqual([])
    expect((await getEntitlementSnapshot(db, org.id)).accessState).toBe(
      "restricted"
    )

    // The write refuses with the specific error, not a generic failure. 402 since #2140:
    // the refusal carries a fix the caller can buy, and the client reads the route from it
    // rather than hard-coding one (khni B1, platform #420 comment 8281379250).
    const refused = expectFailure(
      await owner.api.post(base, { json: party }),
      402
    ) as {
      code?: string
      message?: string
      upgrade?: { path?: string; orgId?: string }
    }
    expect(refused.code).toBe("SUBSCRIPTION_ACCESS_RESTRICTED")
    expect(refused.message).toMatch(/subscription has ended/)
    expect(refused.message).toMatch(/Renewing the subscription/)
    expect(refused.upgrade?.path).toBe("/billing")
    expect(refused.upgrade?.orgId).toBe(org.id)

    // List and detail still return their data.
    const list = expectOk(
      await owner.api.get(base, {
        query: { role: "CUSTOMER", page: 1, pageSize: 20 },
      }),
      200
    ) as {
      data?: unknown[]
    }
    expect(JSON.stringify(list)).toContain("Before Expiry Co")
    const detail = expectOk(
      await owner.api.get(`${base}/${created.id}`, {
        query: { role: "CUSTOMER" },
      }),
      200
    ) as { displayName?: string }
    expect(detail.displayName).toBe("Before Expiry Co")

    // The export a customer actually uses (a POST) still produces a file.
    const exported = expectOk(
      await owner.api.post<{
        fileName: string
        rowCount: number
        content: string
      }>(`/dataExchange/organizations/${org.id}/data-exchange/exports/sync`, {
        json: { entity: "customer", format: "csv" },
      }),
      200
    )
    expect(exported.fileName).toBeTruthy()
    expect(exported.content).toContain("Before Expiry Co")

    // Nothing was deleted by the expiry or the refused write.
    expect(await partyCount()).toBe(before)
  })
})

/**
 * #2239: the state the walk actually found. A trial whose `trial_ends_at` has passed, with the
 * lifecycle sweep **not** run since, so the stored snapshot still says `full`. Before the request
 * path read the subscription row, every write here passed while the banner said the trial was over.
 *
 * The other two cases in the same block are the ones a gate written against `status === "expired"`
 * would break: a trial that has not ended must stay writable, and a cancelled paid plan must not be
 * refused for what the fallback plan still allows.
 */
describe("access gate judges the request by the subscription, not only the snapshot (#2239)", () => {
  let t: TestApp
  let db: typeof import("./db.js").db

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("./db.js")).db
  })

  const plan = async () => {
    const [row] = await db
      .insert(plans)
      .values({
        code: `access_gate_2239_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        name: "Access gate 2239",
        tier: 1,
        isPublic: false,
        isPurchasable: false,
      })
      .returning()
    return row!
  }

  const orgWith = async (values: {
    status: "trialing" | "canceled" | "active"
    trialEndsAt?: Date | null
    trialLapsedAt?: Date | null
    canceledAt?: Date | null
  }) => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const p = await plan()
    // One live subscription per organisation is a database invariant, and creation already
    // subscribes the organisation on the shipped default (#1736), so this replaces it.
    await db.delete(subscriptions).where(eq(subscriptions.orgId, org.id))
    await db.insert(subscriptions).values({
      orgId: org.id,
      planId: p.id,
      status: values.status,
      trialEndsAt: values.trialEndsAt ?? null,
      trialLapsedAt: values.trialLapsedAt ?? null,
      canceledAt: values.canceledAt ?? null,
    })
    return { owner, org }
  }

  const party = (name: string) => ({
    partyType: "ORGANIZATION",
    displayName: name,
    roles: ["CUSTOMER"],
  })

  it("refuses the write when the trial has ended and no sweep has run", async () => {
    const { owner, org } = await orgWith({
      status: "trialing",
      trialEndsAt: new Date(Date.now() - 86_400_000),
    })
    // The premise of the bug: nothing recomputed, so the stored state is still permissive.
    expect((await getEntitlementSnapshot(db, org.id)).accessState).toBe("full")

    const base = `/party/organizations/${org.id}/parties`
    // 402 since the owner's B1 ruling (platform #420 comment 8281379250): a restricted write is
    // a refusal with a fix the caller can buy, so it carries the upgrade payload. The gate still
    // refuses at the request path and writes nothing, which is what this test is about.
    const refused = expectFailure(
      await owner.api.post(base, { json: party("Too Late Co") }),
      402
    ) as { code?: string; upgrade?: { path?: string; orgId?: string } }
    expect(refused.code).toBe("SUBSCRIPTION_ACCESS_RESTRICTED")
    expect(refused.upgrade?.path).toBe("/billing")
    expect(refused.upgrade?.orgId).toBe(org.id)

    // Reads stay open: the customer can still see what it has. This holds because the change
    // refuses the write at the request path and writes nothing, so the snapshot and the module
    // states are exactly as they were. It does **not** cover the state a lifecycle sweep creates:
    // once the sweep stores `restricted`, a module that was live resolves `winding_down`,
    // `isModuleEffective` calls that `frozen`, and the module gate refuses reads too. That read
    // path is its own defect (#2239's remaining half) and this change neither causes nor fixes it.
    const list = expectOk(
      await owner.api.get(base, {
        query: { role: "CUSTOMER", page: 1, pageSize: 20 },
      }),
      200
    )
    expect(list).toBeTruthy()

    // And nothing wrote.
    expect(
      (
        await db
          .select({ n: count() })
          .from(parties)
          .where(eq(parties.orgId, org.id))
      )[0]!.n
    ).toBe(0)
  })

  it("still accepts the write from a trial that has not ended", async () => {
    const { owner, org } = await orgWith({
      status: "trialing",
      trialEndsAt: new Date(Date.now() + 86_400_000),
    })
    expectOk(
      await owner.api.post(`/party/organizations/${org.id}/parties`, {
        json: party("Still Trialing Co"),
      }),
      201
    )
  })

  it("does not refuse a cancelled plan that never lapsed a trial", async () => {
    // Restricted only for what exceeds the default plan, which a fresh organisation does not.
    const { owner, org } = await orgWith({
      status: "canceled",
      canceledAt: new Date(Date.now() - 86_400_000),
      trialLapsedAt: null,
    })
    expectOk(
      await owner.api.post(`/party/organizations/${org.id}/parties`, {
        json: party("Fallback Plan Co"),
      }),
      201
    )
  })
})

/**
 * #2140 against the real app and database: a suspended organization cannot write, and its
 * reads stay open. The snapshot row carries `suspended` (the state a platform-admin suspension
 * recomputes to); before this fix the gate refused only `restricted`, so the create below
 * succeeded.
 */
describe("access gate refuses a suspended organization (#2140)", () => {
  let t: TestApp
  let db: typeof import("./db.js").db

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("./db.js")).db
  })

  it("suspended org: write refused with its own code, list still reads, nothing wrote", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const base = `/party/organizations/${org.id}/parties`
    const party = {
      partyType: "ORGANIZATION",
      displayName: "Suspended Co",
      roles: ["CUSTOMER"],
    }

    await db
      .update(organizationEntitlements)
      .set({ accessState: "suspended" })
      .where(eq(organizationEntitlements.orgId, org.id))
    expect((await getEntitlementSnapshot(db, org.id)).accessState).toBe(
      "suspended"
    )

    const refused = expectFailure(
      await owner.api.post(base, { json: party }),
      403
    ) as { code?: string; message?: string }
    expect(refused.code).toBe("ORGANIZATION_ACCESS_SUSPENDED")
    expect(refused.message).toMatch(/suspended/)
    expect(refused.message).not.toMatch(/Renewing the subscription/)

    const list = expectOk(
      await owner.api.get(base, {
        query: { role: "CUSTOMER", page: 1, pageSize: 20 },
      }),
      200
    )
    expect(list).toBeTruthy()

    expect(
      (
        await db
          .select({ n: count() })
          .from(parties)
          .where(eq(parties.orgId, org.id))
      )[0]!.n
    ).toBe(0)
  })
})

/**
 * #2267: the combination #2140's case does not drive — suspended **and** lapsed. The stored
 * snapshot says `suspended` while the newest subscription is already `canceled` with
 * `trialLapsedAt` set, so a request path that let the lapse decide would answer
 * `SUBSCRIPTION_ACCESS_RESTRICTED` (renew to restore) instead of the suspended refusal
 * (contact support). Suspension outranks the lapse (#2265); this pins that at the route.
 */
describe("access gate refuses a suspended-and-lapsed organization as suspended (#2267)", () => {
  let t: TestApp
  let db: typeof import("./db.js").db

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("./db.js")).db
  })

  it("suspended-and-lapsed org: write refused with the suspended code, list still reads, nothing wrote", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const base = `/party/organizations/${org.id}/parties`
    const party = {
      partyType: "ORGANIZATION",
      displayName: "Suspended And Lapsed Co",
      roles: ["CUSTOMER"],
    }

    const [plan] = await db
      .insert(plans)
      .values({
        code: `access_gate_2267_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        name: "Access gate 2267",
        tier: 1,
        isPublic: false,
        isPurchasable: false,
      })
      .returning()
    // Creation subscribes every organisation on the shipped default (#1736), and one live
    // subscription per organisation is a database invariant, so this replaces it with the
    // dead row a lapsed trial leaves behind.
    const lapsedAt = new Date(Date.now() - 30 * 86_400_000)
    await db.delete(subscriptions).where(eq(subscriptions.orgId, org.id))
    await db.insert(subscriptions).values({
      orgId: org.id,
      planId: plan!.id,
      status: "canceled",
      trialEndsAt: lapsedAt,
      trialLapsedAt: lapsedAt,
      canceledAt: lapsedAt,
    })
    await db
      .update(organizationEntitlements)
      .set({ accessState: "suspended" })
      .where(eq(organizationEntitlements.orgId, org.id))
    expect((await getEntitlementSnapshot(db, org.id)).accessState).toBe(
      "suspended"
    )

    const refused = expectFailure(
      await owner.api.post(base, { json: party }),
      403
    ) as { code?: string; message?: string }
    expect(refused.code).toBe("ORGANIZATION_ACCESS_SUSPENDED")
    expect(refused.code).not.toBe("SUBSCRIPTION_ACCESS_RESTRICTED")
    expect(refused.message).toMatch(/suspended/)
    expect(refused.message).not.toMatch(/Renewing the subscription/)

    const list = expectOk(
      await owner.api.get(base, {
        query: { role: "CUSTOMER", page: 1, pageSize: 20 },
      }),
      200
    )
    expect(list).toBeTruthy()

    expect(
      (
        await db
          .select({ n: count() })
          .from(parties)
          .where(eq(parties.orgId, org.id))
      )[0]!.n
    ).toBe(0)
  })
})
