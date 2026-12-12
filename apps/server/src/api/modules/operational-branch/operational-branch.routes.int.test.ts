import { beforeAll, describe, expect, it } from "vitest"
import { and, eq } from "drizzle-orm"
import { operationalBranches, type OperationalBranch } from "@avuny/db"
import type { OperationalBranchBlockersDto, OperationalBranchDto, OptionListResponse } from "@avuny/contracts"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  type TestApp,
  type TestUser,
} from "../../test-support/index.js"

/**
 * The branch master end to end against a real Postgres (#658 B1).
 *
 * The tenant-isolation case uses an id that is genuinely valid in another organization, not a random
 * uuid: a bogus id fails at the lookup and proves nothing about the organization scope, which is the
 * mistake that let an isolation hole live through its own review (#997).
 */
describe("operational branch routes (integration)", () => {
  let t: TestApp
  let db: Awaited<typeof import("../../db.js")>["db"]

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
  })

  const base = (orgId: string) => `/operationalBranch/organizations/${orgId}/operational-branches`
  const optionsUrl = (orgId: string) => `/operationalBranch/organizations/${orgId}/operational-branch-options`

  const createBranch = async (owner: TestUser, orgId: string, code: string): Promise<OperationalBranchDto> =>
    expectOk(
      await owner.api.post<OperationalBranchDto>(base(orgId), {
        json: { code, nameEn: `Branch ${code}`, nameAr: `فرع ${code}` },
      }),
      201
    )

  const rowsOf = (orgId: string) =>
    db.select().from(operationalBranches).where(eq(operationalBranches.orgId, orgId))

  it("refuses a second branch with the same code in any letter case", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    await createBranch(owner, org.id, "BR-01")
    expectFailure(
      await owner.api.post(base(org.id), { json: { code: "br-01", nameEn: "Dup", nameAr: "مكرر" } }),
      409,
      "OPERATIONAL_BRANCH_CODE_TAKEN"
    )
  })

  it("lets two organizations use the same code", async () => {
    const first = await createUserWithOrganization(t.app)
    const second = await createUserWithOrganization(t.app)
    await createBranch(first.owner, first.org.id, "SHARED")
    const other = await createBranch(second.owner, second.org.id, "SHARED")
    expect(other.code).toBe("SHARED")
  })

  it("keeps exactly one default branch per organization when the flag moves", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const branch = await createBranch(owner, org.id, "BR-02")

    const moved = expectOk(
      await owner.api.post<OperationalBranchDto>(`${base(org.id)}/${branch.id}/set-default`),
      200
    )
    expect(moved.isDefault).toBe(true)

    const all = await rowsOf(org.id)
    const defaults = all.filter((r: OperationalBranch) => r.isDefault)
    expect(defaults.map((r) => r.id)).toEqual([branch.id])
    // MAIN is still there, it simply is not the default any more.
    expect(all.filter((r) => r.code === "MAIN")).toHaveLength(1)
  })

  it("hides another organization's branch behind not-found, using an id that really exists there", async () => {
    const mine = await createUserWithOrganization(t.app)
    const theirs = await createUserWithOrganization(t.app)
    const foreign = await createBranch(theirs.owner, theirs.org.id, "THEIRS")

    // The id is valid; only the organization scope makes it invisible.
    expect(foreign.id).toBeTruthy()
    expectFailure(await mine.owner.api.get(`${base(mine.org.id)}/${foreign.id}`), 404, "OPERATIONAL_BRANCH_NOT_FOUND")
    expectFailure(
      await mine.owner.api.patch(`${base(mine.org.id)}/${foreign.id}`, { json: { nameEn: "Hijacked" } }),
      404,
      "OPERATIONAL_BRANCH_NOT_FOUND"
    )
    expectFailure(
      await mine.owner.api.delete(`${base(mine.org.id)}/${foreign.id}`),
      404,
      "OPERATIONAL_BRANCH_NOT_FOUND"
    )
    // And the foreign branch is untouched.
    const still = await db
      .select()
      .from(operationalBranches)
      .where(and(eq(operationalBranches.orgId, theirs.org.id), eq(operationalBranches.id, foreign.id)))
    expect(still.map((r) => r.nameEn)).toEqual(["Branch THEIRS"])
  })

  it("protects the default branch and says which checks ran", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const main = (await rowsOf(org.id)).find((r: OperationalBranch) => r.isDefault)
    if (!main) throw new Error("the seeded organization has no default branch")

    expectFailure(
      await owner.api.post(`${base(org.id)}/${main.id}/deactivate`),
      409,
      "OPERATIONAL_BRANCH_DEFAULT_PROTECTED"
    )

    const blockers = expectOk(
      await owner.api.get<OperationalBranchBlockersDto>(`${base(org.id)}/${main.id}/blockers`),
      200
    )
    expect(blockers.canDeactivate).toBe(false)
    expect(blockers.registeredKinds).toEqual(["default_branch"])
    expect(blockers.blockers.map((b) => b.kind)).toEqual(["default_branch"])
  })

  it("offers active branches only in the picker, default first", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const extra = await createBranch(owner, org.id, "BR-03")
    expectOk(await owner.api.post(`${base(org.id)}/${extra.id}/deactivate`), 200)

    const main = (await rowsOf(org.id)).find((r: OperationalBranch) => r.isDefault)
    if (!main) throw new Error("the seeded organization has no default branch")

    const options = expectOk(await owner.api.get<OptionListResponse>(optionsUrl(org.id)), 200)
    // The picker item is {id, name}: the default-first order shows as MAIN coming first, and the
    // deactivated branch is absent.
    expect(options.items.map((item) => item.id)).toEqual([main.id])
  })

  it("refuses an anonymous caller", async () => {
    const { org } = await createUserWithOrganization(t.app)
    const res = await t.anonymous.get(base(org.id))
    expect(res.status).toBe(401)
  })
})
