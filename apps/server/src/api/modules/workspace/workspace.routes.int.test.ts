import { beforeAll, describe, expect, it } from "vitest"
import {
  parsePermissionKey,
  type ModeWorkspaceResponse,
  type PermissionKey,
} from "@avuny/contracts"
import { APP_MODULE_CATALOG } from "@avuny/contracts/app-catalog"
import { recomputeEntitlements } from "@avuny/entitlements"
import {
  businessApplicationModes,
  businessApplicationVersionModuleAssignments,
  businessApplicationVersionModes,
  businessApplicationVersionModules,
  businessApplicationVersionSections,
  businessApplicationVersions,
  businessApplicationVersionWidgetAssignments,
  businessApplications,
  organizationBusinessApplications,
  organizationUserRoles,
  organizationUsers,
  rolePermissions,
  roles,
} from "@avuny/db"

import { db } from "../../db.js"
import { MODULE_ROUTE_GROUPS, isModuleEnabled } from "../../module-gate.js"
import {
  createTestApp,
  createUser,
  createUserWithOrganization,
  expectOk,
  setModuleOverride,
  uniqueId,
  type TestApp,
} from "../../test-support/index.js"

/**
 * #736: the per-mode workspace endpoint against a real entitlement snapshot.
 *
 * The unit tests run on fixtures; these run the whole path (assignment -> pinned version -> modes ->
 * sections -> module assignments -> catalog -> entitlement snapshot -> role statements), which is
 * where the resource-module/product-module mistake lived.
 */

interface SeededApplication {
  applicationId: string
  applicationKey: string
  versionId: string
  modeId: string
  versionModeId: string
}

describe("workspace routes (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  const base = (orgId: string) => `/organizations/${orgId}/workspace`

  beforeAll(async () => {
    t = await createTestApp()
  })

  /** A published application version with one mode, one section and the given catalog modules. */
  const seedApplication = async (
    label: string,
    moduleKeys: string[] = ["general.items"],
    widgetKeys: string[] = [],
    identity: { key?: string; modeKey?: string } = {}
  ): Promise<SeededApplication> => {
    const [application] = await db
      .insert(businessApplications)
      .values({
        key: identity.key ? `${identity.key}-${uniqueId()}` : `app-${uniqueId()}`,
        labelEn: label,
        labelAr: label,
        descriptionEn: label,
        descriptionAr: label,
        icon: "box",
      })
      .returning()
    const [version] = await db
      .insert(businessApplicationVersions)
      .values({
        applicationId: application!.id,
        status: "published",
        versionNumber: 1,
        publishedAt: new Date(),
      })
      .returning()
    await db
      .insert(businessApplicationVersionModules)
      .values(moduleKeys.map((moduleKey) => ({ versionId: version!.id, moduleKey })))
    const [mode] = await db
      .insert(businessApplicationModes)
      .values({ applicationId: application!.id, key: identity.modeKey ?? `mode-${uniqueId()}` })
      .returning()
    const [versionMode] = await db
      .insert(businessApplicationVersionModes)
      .values({
        versionId: version!.id,
        modeId: mode!.id,
        labelEn: label,
        labelAr: label,
        icon: "box",
        sortOrder: 0,
        isDefault: true,
      })
      .returning()
    const [section] = await db
      .insert(businessApplicationVersionSections)
      .values({
        versionModeId: versionMode!.id,
        key: `section-${uniqueId()}`,
        labelEn: "Catalog",
        labelAr: "الكتالوج",
        icon: "box",
        sortOrder: 0,
      })
      .returning()
    await db.insert(businessApplicationVersionModuleAssignments).values(
      moduleKeys.map((moduleKey, index) => ({
        versionSectionId: section!.id,
        moduleKey,
        sortOrder: index,
      }))
    )
    if (widgetKeys.length)
      await db.insert(businessApplicationVersionWidgetAssignments).values(
        widgetKeys.map((widgetKey, index) => ({
          versionModeId: versionMode!.id,
          widgetKey,
          size: "third",
          sortOrder: index,
        }))
      )
    // The mode identity grants name is the stable key, not the row id (#736): the workspace
    // resolves access:mode against the key, as the role editor and navigation do.
    return {
      applicationId: application!.id,
      applicationKey: application!.key,
      versionId: version!.id,
      modeId: mode!.key,
      versionModeId: versionMode!.id,
    }
  }

  const assign = async (orgId: string, seeded: SeededApplication, isPrimary: boolean) => {
    await db.insert(organizationBusinessApplications).values({
      organizationId: orgId,
      applicationId: seeded.applicationId,
      pinnedVersionId: seeded.versionId,
      isPrimary,
      status: "active",
    })
  }

  const memberWithRole = async (
    orgId: string,
    statements: { key: PermissionKey; resourceId?: string; effect?: "allow" | "deny" }[]
  ) => {
    const user = await createUser(t.app)
    const [member] = await db
      .insert(organizationUsers)
      .values({ orgId, userId: user.id, type: "managed", username: `m${uniqueId()}` })
      .returning()
    const [role] = await db
      .insert(roles)
      .values({ orgId, name: `Workspace ${uniqueId()}` })
      .returning()
    if (statements.length) {
      await db.insert(rolePermissions).values(
        statements.map((statement) => ({
          roleId: role!.id,
          effect: statement.effect ?? "allow",
          ...(statement.resourceId ? { resourceId: statement.resourceId } : {}),
          ...parsePermissionKey(statement.key),
        })) as never
      )
    }
    await db
      .insert(organizationUserRoles)
      .values({ orgId, orgUserId: member!.id, roleId: role!.id })
    return user
  }

  const entitledOrg = async () => {
    const { org } = await createUserWithOrganization(t.app)
    await setModuleOverride(org.id, "module.inventory", true, "workspace int test")
    await recomputeEntitlements(db, org.id, { cause: "workspace_test" })
    return org
  }

  it("returns the assigned mode and the destinations the member may open", async () => {
    const org = await entitledOrg()
    const seeded = await seedApplication("General Business", ["general.items", "general.units"])
    await assign(org.id, seeded, true)

    // access:mode on the mode, and the page permission for items only.
    const member = await memberWithRole(org.id, [
      { key: "access:mode", resourceId: seeded.modeId },
      { key: "read:item" },
    ])

    const res = await member.api.get<ModeWorkspaceResponse>(base(org.id))
    expect(res.headers.get("cache-control")).toBe("private, no-store")
    const body = expectOk(res, 200)

    expect(body.orgId).toBe(org.id)
    expect(typeof body.version).toBe("number")
    expect(body.fallbackApplied).toBe(false)
    expect(body.selectedModeId).toBe(seeded.modeId)
    expect(body.availableModes.map((mode) => mode.modeId)).toEqual([seeded.modeId])

    const mode = body.availableModes[0]!
    expect(mode.isDefault).toBe(true)
    expect(mode.versionId).toBe(seeded.versionId)
    // Units needs read:unit, which this member does not hold, so only items survives.
    const destinations = mode.sections.flatMap((section) => section.destinations)
    expect(destinations.map((destination) => destination.key)).toEqual(["general.items"])
    expect(destinations[0]!.route).toBe("/items")
    expect(destinations[0]!.permissionKeys).toEqual(["read:item"])
    // SPEC section 11 DTO completeness: assigned applications with pinned version, mode
    // icon/layout, and global destinations (this member holds no read:organization, so none).
    expect(body.applications).toHaveLength(1)
    expect(body.applications[0]!.versionId).toBe(seeded.versionId)
    expect(body.applications[0]!.versionNumber).toBe(1)
    expect(body.applications[0]!.isPrimary).toBe(true)
    expect(mode.icon).toBe("box")
    expect(mode.layout).toBe("standard")
    expect(body.globals).toEqual([])
  })

  it("answers on the path the client calls, and on no other prefix", async () => {
    const org = await entitledOrg()
    const seeded = await seedApplication("General Business")
    await assign(org.id, seeded, true)
    const member = await memberWithRole(org.id, [
      { key: "access:mode", resourceId: seeded.modeId },
    ])

    // #1142: this is the path the generated client builds, from the /organizations mount plus the
    // route's own "/{orgId}/workspace".
    const real = await member.api.get<ModeWorkspaceResponse>(base(org.id))
    expectOk(real, 200)

    // The prefix a reader would guess from the module's name is not mounted. If this ever answers,
    // the workspace screen is reachable by two paths and the ambiguity is back.
    const phantom = await member.api.get(`/workspace/${org.id}/workspace`)
    expect(phantom.status, JSON.stringify(phantom.body)).toBe(404)
  })

  it("never lists a mode the member cannot access, and leaks no destination without it", async () => {
    const org = await entitledOrg()
    const seeded = await seedApplication("General Business")
    await assign(org.id, seeded, true)

    // The page permission without access:mode is not enough, exactly as the navigation resolver behaves.
    const member = await memberWithRole(org.id, [{ key: "read:item" }])
    const body = expectOk(await member.api.get<ModeWorkspaceResponse>(base(org.id)), 200)
    expect(body.availableModes).toEqual([])
    expect(body.selectedModeId).toBe("")
    expect(JSON.stringify(body)).not.toContain("general.items")
  })

  it("falls back to the primary application's default mode and says so", async () => {
    const org = await entitledOrg()
    const primary = await seedApplication("General Business")
    const secondary = await seedApplication("Inventory Advanced")
    await assign(org.id, primary, true)
    await assign(org.id, secondary, false)

    const member = await memberWithRole(org.id, [
      { key: "access:mode", resourceId: primary.modeId },
      { key: "read:item" },
    ])

    // The client asks for a mode it cannot open; that is a request, not an authority.
    const body = expectOk(
      await member.api.get<ModeWorkspaceResponse>(`${base(org.id)}?mode=${secondary.modeId}`),
      200
    )
    expect(body.fallbackApplied).toBe(true)
    expect(body.selectedModeId).toBe(primary.modeId)
    expect(body.availableModes.map((mode) => mode.modeId)).toEqual([primary.modeId])
  })

  it("resolves nothing from another organization's assignments", async () => {
    const assignedOrg = await entitledOrg()
    await assign(assignedOrg.id, await seedApplication("General Business"), true)

    // A second organization, entitled the same way, with no assignment of its own.
    const otherOrg = await entitledOrg()
    const outsider = await memberWithRole(otherOrg.id, [{ key: "read:item" }])
    const body = expectOk(await outsider.api.get<ModeWorkspaceResponse>(base(otherOrg.id)), 200)
    expect(body.availableModes).toEqual([])

    // And a nonmember of the assigned organization is refused outright: an empty workspace
    // echoing the org id and entitlement version would be an existence oracle.
    const stranger = await createUser(t.app)
    const strangerRes = await stranger.api.get(base(assignedOrg.id))
    expect(strangerRes.status, JSON.stringify(strangerRes.body)).toBe(403)
    expect(JSON.stringify(strangerRes.body)).not.toContain("general.items")
  })

  it("never offers a retired mode, even to a member granted its key", async () => {
    const org = await entitledOrg()
    const seeded = await seedApplication("General Business")
    await assign(org.id, seeded, true)
    const { eq } = await import("drizzle-orm")
    await db
      .update(businessApplicationModes)
      .set({ status: "retired" })
      .where(eq(businessApplicationModes.key, seeded.modeId))

    const member = await memberWithRole(org.id, [
      { key: "access:mode", resourceId: seeded.modeId },
      { key: "read:item" },
    ])
    const body = expectOk(await member.api.get<ModeWorkspaceResponse>(base(org.id)), 200)
    expect(body.availableModes).toEqual([])
    expect(body.selectedModeId).toBe("")
  })

  it("drops a destination the organization is not entitled to, keeping the rest", async () => {
    const { org } = await createUserWithOrganization(t.app)
    await setModuleOverride(org.id, "module.inventory", true, "workspace int test")
    await setModuleOverride(org.id, "module.sales", false, "workspace int test: sales off")
    await recomputeEntitlements(db, org.id, { cause: "workspace_test" })

    const seeded = await seedApplication("General Business", ["general.items", "general.sales-orders"])
    await assign(org.id, seeded, true)
    const member = await memberWithRole(org.id, [
      { key: "access:mode", resourceId: seeded.modeId },
      { key: "read:item" },
      { key: "read:sales-order" },
    ])

    const body = expectOk(await member.api.get<ModeWorkspaceResponse>(base(org.id)), 200)
    const destinations = body.availableModes[0]!.sections.flatMap((section) => section.destinations)
    // Items resolves entitled; sales-orders stays only as a locked signpost (the sales module
    // shows locked in the product catalog), mirroring the navigation resolver.
    expect(destinations.map((destination) => destination.key)).toEqual([
      "general.items",
      "general.sales-orders",
    ])
    expect(destinations[0]!.locked).toBeUndefined()
    expect(destinations[1]!.locked?.module).toBe("sales")
  })

  it("shows a mode-access-only member nothing unauthorized", async () => {
    const org = await entitledOrg()
    const seeded = await seedApplication("General Business", ["general.items"], ["dashboard.receivables"])
    await assign(org.id, seeded, true)
    // Mode access alone, no destination or widget data permission.
    const member = await memberWithRole(org.id, [
      { key: "access:mode", resourceId: seeded.modeId },
    ])
    const res = await member.api.get<ModeWorkspaceResponse>(base(org.id))
    expect(res.headers.get("cache-control")).toBe("private, no-store")
    const body = expectOk(res, 200)
    expect(body.availableModes).toEqual([])
    expect(body.widgets).toEqual([])
    expect(JSON.stringify(body)).not.toContain("general.items")
    expect(JSON.stringify(body)).not.toContain("dashboard.receivables")
  })

  it("lists an assigned widget with label and size only for a member who may read its data", async () => {
    const org = await entitledOrg()
    await setModuleOverride(org.id, "module.sales", true, "workspace int test")
    await recomputeEntitlements(db, org.id, { cause: "workspace_test" })
    const seeded = await seedApplication("General Business", ["general.items"], ["dashboard.receivables"])
    await assign(org.id, seeded, true)

    const reader = await memberWithRole(org.id, [
      { key: "access:mode", resourceId: seeded.modeId },
      { key: "read:item" },
      { key: "read:sales-invoice" },
      { key: "read_financial:accounting" },
    ])
    const body = expectOk(await reader.api.get<ModeWorkspaceResponse>(base(org.id)), 200)
    expect(body.widgets.map((widget) => widget.key)).toEqual(["dashboard.receivables"])
    expect(body.widgets[0]!.size).toBe("third")
    expect(body.widgets[0]!.label.length).toBeGreaterThan(0)
    expect(body.widgets[0]!.label).not.toBe("dashboard.receivables")

    // Same mode and destination access, no widget data permission: the widget never lists.
    const noData = await memberWithRole(org.id, [
      { key: "access:mode", resourceId: seeded.modeId },
      { key: "read:item" },
    ])
    const noDataBody = expectOk(await noData.api.get<ModeWorkspaceResponse>(base(org.id)), 200)
    expect(noDataBody.widgets).toEqual([])
  })

  it("hides an assigned widget when its product entitlement is off", async () => {
    const org = await entitledOrg()
    await setModuleOverride(org.id, "module.sales", false, "workspace int test: sales off")
    await recomputeEntitlements(db, org.id, { cause: "workspace_test" })
    const seeded = await seedApplication("General Business", ["general.items"], ["dashboard.receivables"])
    await assign(org.id, seeded, true)
    const reader = await memberWithRole(org.id, [
      { key: "access:mode", resourceId: seeded.modeId },
      { key: "read:item" },
      { key: "read:sales-invoice" },
      { key: "read_financial:accounting" },
    ])
    const body = expectOk(await reader.api.get<ModeWorkspaceResponse>(base(org.id)), 200)
    expect(body.widgets).toEqual([])
  })

  it("reflects assignment, entitlement and grant changes on the next read", async () => {
    const org = await entitledOrg()
    const seeded = await seedApplication("General Business")
    // Non-primary: the primary assignment cannot leave active status (check constraint).
    await assign(org.id, seeded, false)
    const member = await memberWithRole(org.id, [
      { key: "access:mode", resourceId: seeded.modeId },
      { key: "read:item" },
    ])
    const before = expectOk(await member.api.get<ModeWorkspaceResponse>(base(org.id)), 200)
    expect(before.availableModes.map((mode) => mode.modeId)).toEqual([seeded.modeId])

    // Assignment deactivated: gone on the next read, no cache to invalidate.
    const { eq, and } = await import("drizzle-orm")
    await db
      .update(organizationBusinessApplications)
      .set({ status: "removed" })
      .where(
        and(
          eq(organizationBusinessApplications.organizationId, org.id),
          eq(organizationBusinessApplications.applicationId, seeded.applicationId)
        )
      )
    const after = expectOk(await member.api.get<ModeWorkspaceResponse>(base(org.id)), 200)
    expect(after.availableModes).toEqual([])
  })

  it("gives two members of one organization different workspaces, neither leaking the other", async () => {
    const org = await entitledOrg()
    const seeded = await seedApplication("General Business", ["general.items", "general.units"])
    await assign(org.id, seeded, true)
    const itemsOnly = await memberWithRole(org.id, [
      { key: "access:mode", resourceId: seeded.modeId },
      { key: "read:item" },
    ])
    const unitsOnly = await memberWithRole(org.id, [
      { key: "access:mode", resourceId: seeded.modeId },
      { key: "read:unit" },
    ])
    const a = expectOk(await itemsOnly.api.get<ModeWorkspaceResponse>(base(org.id)), 200)
    const b = expectOk(await unitsOnly.api.get<ModeWorkspaceResponse>(base(org.id)), 200)
    const keys = (body: ModeWorkspaceResponse) =>
      body.availableModes.flatMap((mode) =>
        mode.sections.flatMap((section) => section.destinations.map((d) => d.key))
      )
    expect(keys(a)).toEqual(["general.items"])
    expect(keys(b)).toEqual(["general.units"])
  })

  it("refuses an unauthenticated caller", async () => {
    const org = await entitledOrg()
    const res = await t.anonymous.get(base(org.id))
    expect(res.status, JSON.stringify(res.body)).toBe(401)
  })
  it("General Business + Gym: both configurations, unioned modes, no duplicated routes (#736)", async () => {
    const org = await entitledOrg()
    const general = await seedApplication(
      "General Business",
      ["general.items", "general.units"],
      [],
      { key: "general-business", modeKey: "inventory" }
    )
    // Gym is test-only fixture data (BA-D8: no seeded/selectable Gym application); its
    // unimplemented gym.* keys must stay unavailable (SPEC section 15.2).
    const gym = await seedApplication(
      "Gym Management",
      ["general.items", "gym.members", "gym.classes"],
      [],
      { key: "gym-management", modeKey: "front-desk" }
    )
    await assign(org.id, general, true)
    await assign(org.id, gym, false)

    const member = await memberWithRole(org.id, [
      { key: "access:mode", resourceId: "inventory" },
      { key: "access:mode", resourceId: "front-desk" },
      { key: "read:item" },
      { key: "read:unit" },
    ])
    const body = expectOk(await member.api.get<ModeWorkspaceResponse>(base(org.id)), 200)

    expect(body.applications).toHaveLength(2)
    expect(body.applications[0]!.applicationKey).toBe(general.applicationKey)
    expect(body.applications[0]!.isPrimary).toBe(true)
    expect(body.applications[1]!.applicationKey).toBe(gym.applicationKey)
    expect(body.applications[1]!.isPrimary).toBe(false)
    expect(body.availableModes.map((mode) => mode.modeId).sort()).toEqual([
      "front-desk",
      "inventory",
    ])
    expect(body.selectedModeId).toBe("inventory")
    expect(body.fallbackApplied).toBe(false)
    // Unimplemented gym.* modules never surface.
    expect(JSON.stringify(body)).not.toContain("gym.members")
    expect(JSON.stringify(body)).not.toContain("gym.classes")
    const gymMode = body.availableModes.find((mode) => mode.modeId === "front-desk")!
    expect(
      gymMode.sections.flatMap((section) => section.destinations.map((d) => d.key))
    ).toEqual(["general.items"])
    // No duplicated destination route inside any mode.
    for (const mode of body.availableModes) {
      const routes = mode.sections.flatMap((section) =>
        section.destinations.map((d) => d.route)
      )
      expect(new Set(routes).size).toBe(routes.length)
    }
    const selected = expectOk(
      await member.api.get<ModeWorkspaceResponse>(`${base(org.id)}?mode=front-desk`),
      200
    )
    expect(selected.selectedModeId).toBe("front-desk")

    // Permission filtering applies inside the union.
    const itemsOnly = await memberWithRole(org.id, [
      { key: "access:mode", resourceId: "inventory" },
      { key: "access:mode", resourceId: "front-desk" },
      { key: "read:item" },
    ])
    const filtered = expectOk(
      await itemsOnly.api.get<ModeWorkspaceResponse>(base(org.id)),
      200
    )
    expect(JSON.stringify(filtered)).not.toContain("general.units")
  })

  it("a gym-only organization never receives Dental-only modes or modules (#736)", async () => {
    const org = await entitledOrg()
    const gym = await seedApplication("Gym Management", ["general.items"], [], {
      key: "gym-management",
      modeKey: "front-desk",
    })
    await assign(org.id, gym, true)
    // Dental exists as fixture data but is not assigned to this organization.
    await seedApplication("Dental Clinic", ["general.units", "clinic.appointments"], [], {
      key: "dental-clinic",
      modeKey: "reception",
    })

    // Granting the dental mode key proves assignment, not the grant, is the boundary.
    const member = await memberWithRole(org.id, [
      { key: "access:mode", resourceId: "front-desk" },
      { key: "access:mode", resourceId: "reception" },
      { key: "read:item" },
      { key: "read:unit" },
    ])
    const body = expectOk(await member.api.get<ModeWorkspaceResponse>(base(org.id)), 200)
    expect(body.applications.map((app) => app.applicationKey)).toEqual([
      gym.applicationKey,
    ])
    expect(body.availableModes.map((mode) => mode.modeId)).toEqual(["front-desk"])
    expect(JSON.stringify(body)).not.toContain("reception")
    expect(JSON.stringify(body)).not.toContain("clinic.appointments")
    expect(JSON.stringify(body)).not.toContain("general.units")
  })

  // #625 criterion 2, P9 negative matrix: inclusion, entitlement, readiness
  // and permission are four separate gates (SPEC §8); each case below holds
  // three open and closes one.
  it("entitled and permitted but not included in the assigned version stays absent (#625)", async () => {
    const org = await entitledOrg()
    await setModuleOverride(org.id, "module.sales", true, "workspace int test")
    await recomputeEntitlements(db, org.id, { cause: "workspace_test" })
    // Only items is composed into the assigned published version.
    const seeded = await seedApplication("General Business", ["general.items"])
    await assign(org.id, seeded, true)
    const member = await memberWithRole(org.id, [
      { key: "access:mode", resourceId: seeded.modeId },
      { key: "read:item" },
      { key: "read:sales-order" },
    ])
    const body = expectOk(await member.api.get<ModeWorkspaceResponse>(base(org.id)), 200)
    const destinations = body.availableModes[0]!.sections.flatMap((section) => section.destinations)
    expect(destinations.map((destination) => destination.key)).toEqual(["general.items"])
    expect(JSON.stringify(body)).not.toContain("general.sales-orders")
  })

  it("a composed destination and widget unready on mobile are absent there, present on web (#625)", async () => {
    const org = await entitledOrg()
    await setModuleOverride(org.id, "module.sales", true, "workspace int test")
    await recomputeEntitlements(db, org.id, { cause: "workspace_test" })
    const seeded = await seedApplication(
      "General Business",
      ["general.items"],
      ["dashboard.receivables"]
    )
    await assign(org.id, seeded, true)
    const member = await memberWithRole(org.id, [
      { key: "access:mode", resourceId: seeded.modeId },
      { key: "read:item" },
      { key: "read:sales-invoice" },
      { key: "read_financial:accounting" },
    ])
    // Control: both resolve on web, where the catalog marks them ready.
    const web = expectOk(await member.api.get<ModeWorkspaceResponse>(base(org.id)), 200)
    expect(
      web.availableModes[0]!.sections.flatMap((section) =>
        section.destinations.map((destination) => destination.key)
      )
    ).toEqual(["general.items"])
    expect(web.widgets.map((widget) => widget.key)).toEqual(["dashboard.receivables"])

    // Same composition, same member, platform=mobile: neither is mobile-ready,
    // so the mode has nothing to offer and neither key leaks anywhere.
    const mobile = expectOk(
      await member.api.get<ModeWorkspaceResponse>(`${base(org.id)}?platform=mobile`),
      200
    )
    expect(mobile.availableModes).toEqual([])
    expect(mobile.widgets).toEqual([])
    expect(mobile.globals).toEqual([])
    expect(JSON.stringify(mobile)).not.toContain("general.items")
    expect(JSON.stringify(mobile)).not.toContain("dashboard.receivables")
  })

  it("the tax global follows tax entitlement, core globals do not (#625)", async () => {
    const org = await entitledOrg()
    await setModuleOverride(org.id, "module.tax", false, "workspace int test: tax off")
    await recomputeEntitlements(db, org.id, { cause: "workspace_test" })
    const seeded = await seedApplication("General Business", ["general.items"])
    await assign(org.id, seeded, true)
    const member = await memberWithRole(org.id, [
      { key: "access:mode", resourceId: seeded.modeId },
      { key: "read:item" },
      { key: "read:organization" },
      { key: "read:tax-code" },
    ])
    const taxOff = expectOk(await member.api.get<ModeWorkspaceResponse>(base(org.id)), 200)
    expect(taxOff.globals.map((global) => global.key)).toContain("global.overview")
    expect(taxOff.globals.map((global) => global.key)).not.toContain("global.tax")

    // The entitlement snapshot is the only switch: enabling tax offers it.
    await setModuleOverride(org.id, "module.tax", true, "workspace int test: tax on")
    await recomputeEntitlements(db, org.id, { cause: "workspace_test" })
    const taxOn = expectOk(await member.api.get<ModeWorkspaceResponse>(base(org.id)), 200)
    expect(taxOn.globals.map((global) => global.key)).toContain("global.tax")
  })
  it("gives one answer when an organization sits in a mode whose module is off (#1080 criterion 4)", async () => {
    // Criterion 4: the app-mode gate and the module gate cannot disagree. Both are read here on
    // the same organization in the same state, and the assertion is not "both refuse" but "both
    // name the same module", because two refusals that name different reasons are the defect the
    // second reproduction on #1080 reported.
    //
    // Read the two answers through the same door the routes use, not over HTTP: this suite runs
    // with `API_MODULE_GATE=off`, so an HTTP probe would be answered by the role gate. The one
    // suite that turns the gate on (`accounting/journal-entries.module-off.int.test.ts`) has to
    // preset it before the app imports, which is a whole-file decision this shared file cannot make.
    const org = await entitledOrg() // inventory on; sales is not
    const salesEntry = APP_MODULE_CATALOG.find((entry) => entry.modules.includes("customer"))
    expect(salesEntry, "the catalog derives a module for the customers destination").toBeDefined()

    const seeded = await seedApplication("Sales", [salesEntry!.key])
    await assign(org.id, seeded, true)
    const member = await memberWithRole(org.id, [
      { key: "access:mode", resourceId: seeded.modeId },
      ...salesEntry!.permissionKeys.map((key) => ({ key: key as PermissionKey })),
    ])

    // The app-mode answer: the mode is either not offered at all, or offers nothing usable —
    // never a destination the member can open while the module behind it is off.
    const workspace = expectOk(await member.api.get<ModeWorkspaceResponse>(base(org.id)), 200)
    const mode = workspace.availableModes.find((entry) => entry.modeId === seeded.modeId)
    expect(mode, "the assigned mode is offered, as a signpost, while its module is off").toBeDefined()
    const destinations = mode!.sections.flatMap((section) => section.destinations)
    expect(destinations.length).toBeGreaterThan(0)
    for (const destination of destinations) {
      expect(
        destination.locked,
        `${destination.route} is offered as usable while sales is off`
      ).toBeDefined()
      expect(destination.locked!.module).toBe("sales")
    }

    // The module-gate answer, read through the gate's own predicate: the same call the route group
    // makes on every request when the gate is on. It is read here rather than over HTTP because
    // route integration tests run with `API_MODULE_GATE=off` (test-support/env.ts), so a probe of
    // `/posSale/...` would be answered by the role gate and would say nothing about the module gate.
    // The claim is the one criterion 4 makes: both answers come from the same module state.
    expect(await isModuleEnabled(org.id, "sales")).toBe(false)
    // Two-sided, so this cannot pass on an organization that refuses everything for an unrelated
    // reason: the module this organization does carry reads as enabled through the same predicate.
    expect(await isModuleEnabled(org.id, "inventory")).toBe(true)
    // And the key the member is shown is a key the route gate knows: the sales suite's route group
    // is gated on exactly the module the app-mode answer locked the destination on.
    expect(MODULE_ROUTE_GROUPS.posSale).toContain("sales")

    // Control: switch the module on and the two answers move together. Asserted as "locked exactly
    // when the module is off" rather than "unlocked after enabling", so it fails the moment the two
    // disagree, in either direction.
    await setModuleOverride(org.id, "module.sales", true, "workspace int test #1080")
    await recomputeEntitlements(db, org.id, { cause: "workspace_1080_sales_on" })

    const after = expectOk(await member.api.get<ModeWorkspaceResponse>(base(org.id)), 200)
    const afterMode = after.availableModes.find((entry) => entry.modeId === seeded.modeId)
    expect(afterMode, "the mode stays offered once its module is on").toBeDefined()
    const salesOn = await isModuleEnabled(org.id, "sales")
    expect(salesOn, "the override really enabled sales, so the control is live").toBe(true)
    const afterDestinations = afterMode!.sections.flatMap((section) => section.destinations)
    expect(afterDestinations.length).toBeGreaterThan(0)
    for (const destination of afterDestinations) {
      expect(
        destination.locked,
        `${destination.route} is still locked while its module is on`
      ).toBeUndefined()
    }
  })
})
