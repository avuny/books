import { beforeAll, describe, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import { operationalBranches } from "@avuny/db"
import { createTestApp, createUserWithOrganization, type TestApp } from "../../test-support/index.js"
import { seedOperationalBranchDefaults } from "./operational-branch.defaults.js"

/**
 * MAIN for every new organization, against a real Postgres (#658 B1-PLAN section 6).
 *
 * "Exactly one MAIN" is a statement about idempotence, so the invariant is asserted after a second
 * run of the seed, not only after the first: a seed that inserts blindly passes the first assertion
 * and fails the second, which is the failure this file exists to catch.
 */
describe("MAIN branch seed (integration)", () => {
  let t: TestApp
  let db: Awaited<typeof import("../../db.js")>["db"]

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
  })

  const rows = (orgId: string) =>
    db.select().from(operationalBranches).where(eq(operationalBranches.orgId, orgId))
  const runSeed = (orgId: string) => db.transaction((tx) => seedOperationalBranchDefaults(tx, orgId))

  it("gives a new organization exactly one MAIN branch and makes it the default", async () => {
    const { org } = await createUserWithOrganization(t.app)
    const all = await rows(org.id)
    expect(all.map((r) => ({ code: r.code, isDefault: r.isDefault, status: r.status }))).toEqual([
      { code: "MAIN", isDefault: true, status: "ACTIVE" },
    ])
  })

  it("keeps one MAIN and one default after the seed runs again", async () => {
    const { org } = await createUserWithOrganization(t.app)
    const before = await rows(org.id)

    await runSeed(org.id)
    await runSeed(org.id)

    const after = await rows(org.id)
    expect(after).toHaveLength(before.length)
    expect(after.filter((r) => r.code.toUpperCase() === "MAIN")).toHaveLength(1)
    expect(after.filter((r) => r.isDefault)).toHaveLength(1)
    // Same row, not a replacement: a re-run must not delete and recreate MAIN.
    expect(after.map((r) => r.id)).toEqual(before.map((r) => r.id))
  })

  it("leaves a MAIN the user created earlier untouched", async () => {
    const { org } = await createUserWithOrganization(t.app)
    await db.delete(operationalBranches).where(eq(operationalBranches.orgId, org.id))
    await db.insert(operationalBranches).values({
      orgId: org.id,
      code: "MAIN",
      nameEn: "My own main",
      nameAr: "الرئيسي الخاص",
      type: "other",
      status: "ACTIVE",
      isDefault: false,
    })

    await runSeed(org.id)

    const all = await rows(org.id)
    expect(all.map((r) => ({ code: r.code, nameEn: r.nameEn, isDefault: r.isDefault }))).toEqual([
      { code: "MAIN", nameEn: "My own main", isDefault: false },
    ])
  })
})
