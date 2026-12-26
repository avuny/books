import { beforeAll, describe, expect, it } from "vitest"
import { count, eq } from "drizzle-orm"
import {
  getEntitlementSnapshot,
  recomputeEntitlements,
  runLifecycleSweep,
} from "@avuny/entitlements"
import { organizations, parties, plans, subscriptions } from "@avuny/db"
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

    // The write refuses with the specific error, not a generic failure.
    const refused = expectFailure(
      await owner.api.post(base, { json: party }),
      402
    ) as { code?: string; message?: string }
    expect(refused.code).toBe("SUBSCRIPTION_ACCESS_RESTRICTED")
    expect(refused.message).toMatch(/subscription has ended/)
    expect(refused.message).toMatch(/Renewing the subscription/)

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
  it("suspended org: writes refused with its own code, reads/export open (#2140)", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const base = `/party/organizations/${org.id}/parties`
    const party = {
      partyType: "ORGANIZATION",
      displayName: "Suspended Co",
      roles: ["CUSTOMER"],
    }

    // Full access first, so the refusal below cannot be explained by anything else.
    const created = expectOk(
      await owner.api.post<{ id: string }>(base, { json: party }),
      201
    )

    // A platform admin suspends the organization (fraud/abuse), then the snapshot is recomputed.
    await db
      .update(organizations)
      .set({ status: "suspended" })
      .where(eq(organizations.id, org.id))
    await recomputeEntitlements(db, org.id, { cause: "access_gate_test" })
    expect((await getEntitlementSnapshot(db, org.id)).accessState).toBe(
      "suspended"
    )

    const refused = expectFailure(
      await owner.api.post(base, { json: { ...party, displayName: "After" } }),
      403
    ) as { code?: string; message?: string }
    expect(refused.code).toBe("ORGANIZATION_ACCESS_SUSPENDED")
    // Suspension is not a billing state: the money message would be a lie.
    expect(refused.message ?? "").not.toMatch(/Renewing the subscription/)

    // Reads and export stay open: a suspended tenant keeps its own data.
    const list = expectOk(
      await owner.api.get<{ data?: unknown[] }>(base, {
        query: { role: "CUSTOMER", page: 1, pageSize: 20 },
      }),
      200
    )
    expect(JSON.stringify(list)).toContain("Suspended Co")
    const exported = expectOk(
      await owner.api.post<{ content: string }>(
        `/dataExchange/organizations/${org.id}/data-exchange/exports/sync`,
        { json: { entity: "customer", format: "csv" } }
      ),
      200
    )
    expect(exported.content).toContain("Suspended Co")
    expect(created.id).toBeTruthy()
  })
})
