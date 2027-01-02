import { beforeAll, describe, expect, it } from "vitest"
import {
  parsePermissionKey,
  type NavigationResponse,
  type PermissionKey,
} from "@avuny/contracts"
import {
  organizationModules,
  organizationUserRoles,
  organizationUsers,
  rolePermissions,
  roles,
} from "@avuny/db"
import { recomputeEntitlements } from "@avuny/entitlements"

import { db } from "../../db.js"
import {
  createTestApp,
  createUser,
  createUserWithOrganization,
  expectHeader,
  expectOk,
  setModuleOverride,
  uniqueId,
  type TestApp,
} from "../../test-support/index.js"

/** P3-10: owner, nonmember, entitlement states, roles, platform filters and empty modes. */

describe("navigation routes (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  const base = (orgId: string) => `/organizations/${orgId}/navigation`

  beforeAll(async () => {
    t = await createTestApp()
  })

  const memberWithRole = async (
    orgId: string,
    statements: {
      key: PermissionKey
      resourceId?: string
      effect?: "allow" | "deny"
    }[]
  ) => {
    const user = await createUser(t.app)
    const [m] = await db
      .insert(organizationUsers)
      .values({
        orgId,
        userId: user.id,
        type: "managed",
        username: `m${uniqueId()}`,
      })
      .returning()
    const [role] = await db
      .insert(roles)
      .values({ orgId, name: `Nav ${uniqueId()}` })
      .returning()
    if (statements.length) {
      await db.insert(rolePermissions).values(
        statements.map((s) => ({
          roleId: role!.id,
          effect: s.effect ?? "allow",
          // resourceId is NOT NULL with default "*": omit it for unscoped keys.
          ...(s.resourceId ? { resourceId: s.resourceId } : {}),
          ...parsePermissionKey(s.key),
        })) as never
      )
    }
    await db
      .insert(organizationUserRoles)
      .values({ orgId, orgUserId: m!.id, roleId: role!.id })
    return user
  }

  it("resolves the full navigation for the owner, private/no-store, deterministic", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    await setModuleOverride(org.id, "module.inventory", true, "nav int test")
    await setModuleOverride(org.id, "module.tax", true, "nav int test")
    await recomputeEntitlements(db, org.id, { cause: "nav_test" })

    const res = await owner.api.get<NavigationResponse>(base(org.id))
    expectHeader(res, "cache-control", "private, no-store")
    const body = expectOk(res, 200)
    expect(body.orgId).toBe(org.id)
    expect(typeof body.version).toBe("number")
    expect(body.platform).toBe("web")
    const inv = body.modes.find((m) => m.id === "inventory")
    expect(inv).toBeDefined()
    expect(
      inv!.sections.flatMap((s) => s.destinations.map((d) => d.id))
    ).toContain("inventory.items")
    expect(inv!.home).toBe("inventory.items")
    // Owner holds read:organization, so core globals resolve; tax needs its own suite.
    expect(body.globals.map((g) => g.id)).toContain("global.overview")
    expect(body.globals.map((g) => g.id)).toContain("global.tax")

    const again = expectOk(
      await owner.api.get<NavigationResponse>(base(org.id)),
      200
    )
    expect(again).toEqual(body)
  })

  it("hides a mode the owner switched off, keeping the rest", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    await setModuleOverride(org.id, "module.inventory", true, "nav int test")
    await recomputeEntitlements(db, org.id, { cause: "nav_test" })
    const before = expectOk(
      await owner.api.get<NavigationResponse>(base(org.id)),
      200
    )
    expect(before.modes.map((m) => m.id)).toContain("inventory")

    // Switched off is the owner's choice, not an advert: the mode goes away entirely.
    await db
      .insert(organizationModules)
      .values({
        orgId: org.id,
        moduleKey: "module.inventory",
        enabled: false,
      })
      .onConflictDoUpdate({
        target: [organizationModules.orgId, organizationModules.moduleKey],
        set: { enabled: false },
      })
    await recomputeEntitlements(db, org.id, { cause: "nav_test: switched off" })
    const after = expectOk(
      await owner.api.get<NavigationResponse>(base(org.id)),
      200
    )
    // No destination of the switched-off suite is offered anywhere in the tree. The mode itself
    // may still hold a shared destination, so the assertion is on what a user can reach.
    const offered = after.modes
      .flatMap((m) => m.sections.flatMap((s) => s.destinations))
      .filter((d) => d.product === "inventory")
    expect(offered).toEqual([])
    expect(after.globals.map((g) => g.id)).toContain("global.overview")
  })

  it("keeps a mode the plan excludes as locked signposts (#957)", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    await setModuleOverride(
      org.id,
      "module.inventory",
      false,
      "nav int test: not in plan"
    )
    await recomputeEntitlements(db, org.id, { cause: "nav_test" })

    const body = expectOk(
      await owner.api.get<NavigationResponse>(base(org.id)),
      200
    )
    const mode = body.modes.find((m) => m.id === "inventory")
    expect(mode).toBeDefined()
    const destinations = mode!.sections.flatMap((s) => s.destinations)
    expect(destinations.length).toBeGreaterThan(0)
    expect(destinations.every((d) => d.locked !== undefined)).toBe(true)
  })

  it("resolves nothing for a nonmember", async () => {
    const { org } = await createUserWithOrganization(t.app)
    const outsider = await createUser(t.app)
    const body = expectOk(
      await outsider.api.get<NavigationResponse>(base(org.id)),
      200
    )
    expect(body.modes).toEqual([])
    expect(body.globals).toEqual([])
  })

  it("resolves nothing for a managed member with no role statements", async () => {
    const { org } = await createUserWithOrganization(t.app)
    await setModuleOverride(org.id, "module.inventory", true, "nav int test")
    await recomputeEntitlements(db, org.id, { cause: "nav_test" })
    const member = await memberWithRole(org.id, [])
    const body = expectOk(
      await member.api.get<NavigationResponse>(base(org.id)),
      200
    )
    expect(body.modes).toEqual([])
    expect(body.globals).toEqual([])
  })

  it("filters modes and destinations by the member's role statements", async () => {
    const { org } = await createUserWithOrganization(t.app)
    await setModuleOverride(org.id, "module.inventory", true, "nav int test")
    await setModuleOverride(org.id, "module.accounting", true, "nav int test")
    await recomputeEntitlements(db, org.id, { cause: "nav_test" })

    // access:mode inventory + read:item only: inventory mode with just the items destination.
    const member = await memberWithRole(org.id, [
      { key: "access:mode", resourceId: "inventory" },
      { key: "read:item" },
    ])
    const body = expectOk(
      await member.api.get<NavigationResponse>(base(org.id)),
      200
    )
    expect(body.modes.map((m) => m.id)).toEqual(["inventory"])
    const inv = body.modes[0]!
    expect(
      inv.sections.flatMap((s) => s.destinations.map((d) => d.id))
    ).toEqual(["inventory.items"])
    expect(body.globals).toEqual([])

    // Resource permissions without access:mode: no mode at all.
    const noModeAccess = await memberWithRole(org.id, [{ key: "read:item" }])
    const body2 = expectOk(
      await noModeAccess.api.get<NavigationResponse>(base(org.id)),
      200
    )
    expect(body2.modes).toEqual([])

    // access:mode without resource permissions: no destination survives, mode dropped.
    const noResource = await memberWithRole(org.id, [
      { key: "access:mode", resourceId: "inventory" },
    ])
    const body3 = expectOk(
      await noResource.api.get<NavigationResponse>(base(org.id)),
      200
    )
    expect(body3.modes).toEqual([])
  })

  it("applies the platform hint as a presentation filter only", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    await setModuleOverride(org.id, "module.inventory", true, "nav int test")
    await recomputeEntitlements(db, org.id, { cause: "nav_test" })
    // Nothing is mobile-ready in the registry yet (P5): modes and globals come back empty.
    const mobile = expectOk(
      await owner.api.get<NavigationResponse>(
        `${base(org.id)}?platform=mobile`
      ),
      200
    )
    expect(mobile.platform).toBe("mobile")
    expect(mobile.modes).toEqual([])
    expect(mobile.globals).toEqual([])
  })
})
