import { beforeEach, describe, expect, it, vi } from "vitest"
import type { OrganizationUser, Role, Tx } from "@avuny/db"
import type { EffectivePermissions, PermissionStatement } from "@avuny/contracts"
import { createRoleService } from "./role.service.js"
import type { PermissionResolver } from "./role.permissions.js"
import type { RoleRepository } from "./role.repository.js"
import type { OrganizationModeCatalogSource } from "../shared/organization-mode-catalog.source.js"

// The sentence the caller is shown (#2166 review): asserted here so a wrong one cannot ship through
// a green suite that only checks the code.
const ESCALATION_MSG =
  "You cannot grant permissions you do not hold, assign a role to yourself, or change a role you hold yourself"

vi.mock("../../db.js", () => ({ db: {} }))

const NOW = new Date("2026-10-28T09:00:00Z")
const allow = (resource: string, action: string): PermissionStatement => ({
  effect: "allow",
  resource: resource as PermissionStatement["resource"],
  action: action as PermissionStatement["action"],
  resourceId: "*",
})

const role = (o: Partial<Role> = {}): Role => ({
  id: "role-1",
  orgId: "org-1",
  name: "Cashier",
  description: null,
  createdAt: NOW,
  updatedAt: NOW,
  ...o,
})
const member = (o: Partial<OrganizationUser> = {}): OrganizationUser => ({
  id: "m-sara",
  orgId: "org-1",
  userId: "u-sara",
  type: "managed",
  username: "sara",
  isActive: true,
  isPosPinEligible: false,
  removedAt: null,
  removedBy: null,
  lastAccessedAt: null,
  createdAt: NOW,
  updatedAt: NOW,
  ...o,
})

function setup() {
  const repository = {
    transaction: vi.fn(async (fn: (tx: Tx) => unknown) => fn({} as Tx)),
    lockOrgRoles: vi.fn(async () => {}),
    findVisibleById: vi.fn(),
    findVisibleByIds: vi.fn(),
    nameTaken: vi.fn(async () => false),
    list: vi.fn(),
    insertRole: vi.fn(),
    updateRole: vi.fn(),
    deleteRole: vi.fn(),
    listStatements: vi.fn(async () => [allow("role", "read")]),
    listStatementsForRoles: vi.fn(async () => new Map<string, PermissionStatement[]>()),
    replaceStatements: vi.fn(async () => {}),
    countAssignments: vi.fn(async () => 0),
    countOrgAssignments: vi.fn(async () => 0),
    findMember: vi.fn(),
    findMembership: vi.fn(async (): Promise<OrganizationUser | null> => null),
    listMemberRoles: vi.fn(async () => [] as Role[]),
    applyMemberRoles: vi.fn(async () => {}),
  }
  const resolver = {
    resolve: vi.fn(async (): Promise<EffectivePermissions> => ({ kind: "owner" })),
    invalidateMember: vi.fn(async () => {}),
    invalidateRole: vi.fn(async () => {}),
  }
  const features = { has: vi.fn(async () => true) }
  const activityLog = { log: vi.fn(async () => {}) }
  const service = createRoleService({
    repository: repository as unknown as RoleRepository,
    resolver: resolver as unknown as PermissionResolver,
    features,
    activityLog,
  })
  return { repository, resolver, features, activityLog, service }
}

describe("roleService", () => {
  let t: ReturnType<typeof setup>
  beforeEach(() => {
    t = setup()
  })

  describe("create", () => {
    const input = {
      name: "Cashier",
      permissions: [
        { effect: "allow" as const, resource: "role", action: "read", resourceId: "*" },
        { effect: "allow" as const, resource: "role", action: "read", resourceId: "*" }, // duplicate
      ],
    }

    it("requires the customRoles plan feature", async () => {
      t.features.has.mockResolvedValueOnce(false)
      const res = await t.service.create("u-owner", "org-1", input)
      expect(res).toMatchObject({ success: false, error: "ROLE_FEATURE_NOT_AVAILABLE" })
      expect(t.repository.transaction).not.toHaveBeenCalled()
    })

    it("only accepts permissions from the catalog", async () => {
      const res = await t.service.create("u-owner", "org-1", {
        name: "X1",
        permissions: [{ effect: "allow", resource: "spaceship", action: "fly", resourceId: "*" }],
      })
      expect(res).toMatchObject({ success: false, error: "ROLE_INVALID_PERMISSION" })
    })

    it("rejects names that clash with a system or custom role (checked under the org lock)", async () => {
      t.repository.nameTaken.mockResolvedValue(true)
      const res = await t.service.create("u-owner", "org-1", input)
      expect(res).toMatchObject({ success: false, error: "ROLE_NAME_TAKEN" })
      const lock = t.repository.lockOrgRoles.mock.invocationCallOrder[0]!
      expect(lock).toBeLessThan(t.repository.nameTaken.mock.invocationCallOrder[0]!)
    })

    it("maps the unique index to NAME_TAKEN too (race)", async () => {
      t.repository.insertRole.mockResolvedValue({ ok: false, reason: "name_taken" })
      const res = await t.service.create("u-owner", "org-1", input)
      expect(res).toMatchObject({ success: false, error: "ROLE_NAME_TAKEN" })
    })

    it("creates the role, de-duplicates statements, and audits", async () => {
      t.repository.insertRole.mockResolvedValue({ ok: true, row: role() })
      const res = await t.service.create("u-owner", "org-1", input)
      expect(res).toMatchObject({ success: true })
      expect(t.repository.replaceStatements).toHaveBeenCalledWith("role-1", [allow("role", "read")], expect.anything())
      expect(t.activityLog.log).toHaveBeenCalledWith(expect.objectContaining({ action: "role.created", resourceId: "role-1" }))
    })
  })

  describe("update", () => {
    const modeAllow = (modeId: string): PermissionStatement => ({
      effect: "allow",
      resource: "mode" as PermissionStatement["resource"],
      action: "access" as PermissionStatement["action"],
      resourceId: modeId,
    })

    it("system roles are read-only", async () => {
      t.repository.findVisibleById.mockResolvedValue(role({ orgId: null }))
      const res = await t.service.update("u-owner", "org-1", "role-1", { name: "Hacked" })
      expect(res).toMatchObject({ success: false, error: "ROLE_SYSTEM_READONLY" })
    })

    it("a system role refuses as read-only before any statement is judged (#1402)", async () => {
      // The mode grant would fail validation on this organization (no catalog wired, so the
      // catalog is empty); the answer must still be that the role is read-only, not 422.
      t.repository.findVisibleById.mockResolvedValue(role({ orgId: null }))
      const res = await t.service.update("u-owner", "org-1", "role-1", {
        name: "Hacked",
        permissions: [modeAllow("inventory")],
      })
      expect(res).toMatchObject({ success: false, error: "ROLE_SYSTEM_READONLY" })
      expect(t.repository.updateRole).not.toHaveBeenCalled()
      expect(t.repository.replaceStatements).not.toHaveBeenCalled()
    })

    it("round-trips stored mode grants on an unassigned organization (#1402)", async () => {
      // No catalog source wired is the no-application case: an empty catalog. The stored mode
      // grant is sent back unchanged alongside a rename and must neither trap the save nor be
      // dropped.
      const stored = [allow("role", "read"), modeAllow("inventory")]
      t.repository.findVisibleById.mockResolvedValue(role())
      t.repository.listStatements.mockResolvedValue(stored)
      t.repository.updateRole.mockResolvedValue({ ok: true, row: role({ name: "Till" }) })
      const res = await t.service.update("u-owner", "org-1", "role-1", {
        name: "Till",
        permissions: stored.map((s) => ({ ...s })),
      })
      expect(res).toMatchObject({ success: true })
      expect(t.repository.replaceStatements).toHaveBeenCalledWith(
        "role-1",
        stored,
        expect.anything()
      )
    })

    it("still rejects a newly added mode the organization does not own (#1402)", async () => {
      t.repository.findVisibleById.mockResolvedValue(role())
      t.repository.listStatements.mockResolvedValue([allow("role", "read")])
      const res = await t.service.update("u-owner", "org-1", "role-1", {
        permissions: [allow("role", "read"), modeAllow("inventory")],
      })
      expect(res).toMatchObject({ success: false, error: "ROLE_INVALID_PERMISSION" })
      expect(JSON.stringify(res)).toContain("unknown_mode")
      expect(t.repository.updateRole).not.toHaveBeenCalled()
      expect(t.repository.replaceStatements).not.toHaveBeenCalled()
    })

    it("still rejects a changed statement, even one naming a stored mode (#1402)", async () => {
      t.repository.findVisibleById.mockResolvedValue(role())
      t.repository.listStatements.mockResolvedValue([modeAllow("inventory")])
      const res = await t.service.update("u-owner", "org-1", "role-1", {
        permissions: [{ ...modeAllow("inventory"), effect: "deny" as const }],
      })
      expect(res).toMatchObject({ success: false, error: "ROLE_INVALID_PERMISSION" })
      expect(t.repository.replaceStatements).not.toHaveBeenCalled()
    })

    it("replacing permissions invalidates every holder's cached statements", async () => {
      t.repository.findVisibleById.mockResolvedValue(role())
      t.repository.updateRole.mockResolvedValue({ ok: true, row: role() })
      const res = await t.service.update("u-owner", "org-1", "role-1", {
        permissions: [allow("role", "read")].map((s) => ({ ...s })),
      })
      expect(res).toMatchObject({ success: true })
      expect(t.resolver.invalidateRole).toHaveBeenCalledWith("role-1")
    })

    it("renaming alone does not touch statements or caches", async () => {
      t.repository.findVisibleById.mockResolvedValue(role())
      t.repository.updateRole.mockResolvedValue({ ok: true, row: role({ name: "Till" }) })
      await t.service.update("u-owner", "org-1", "role-1", { name: "Till" })
      expect(t.repository.replaceStatements).not.toHaveBeenCalled()
      expect(t.resolver.invalidateRole).not.toHaveBeenCalled()
    })
  })

  describe("remove", () => {
    it("refuses system roles and roles that are still assigned", async () => {
      t.repository.findVisibleById.mockResolvedValueOnce(role({ orgId: null }))
      expect(await t.service.remove("u-owner", "org-1", "role-1")).toMatchObject({ error: "ROLE_SYSTEM_READONLY" })

      t.repository.findVisibleById.mockResolvedValueOnce(role())
      t.repository.countAssignments.mockResolvedValueOnce(2)
      expect(await t.service.remove("u-owner", "org-1", "role-1")).toMatchObject({ error: "ROLE_IN_USE" })
      expect(t.repository.deleteRole).not.toHaveBeenCalled()
    })

    it("deletes an unassigned custom role and audits", async () => {
      t.repository.findVisibleById.mockResolvedValue(role())
      t.repository.deleteRole.mockResolvedValue({ ok: true })
      const res = await t.service.remove("u-owner", "org-1", "role-1")
      expect(res).toMatchObject({ success: true })
      expect(t.activityLog.log).toHaveBeenCalledWith(expect.objectContaining({ action: "role.deleted" }))
    })
  })

  describe("setMemberRoles", () => {
    beforeEach(() => {
      t.repository.findMember.mockResolvedValue(member())
      t.repository.findVisibleByIds.mockImplementation(async (_o: string, ids: string[]) =>
        ids.map((id) => role({ id }))
      )
    })

    it("only active managed members can hold roles", async () => {
      t.repository.findMember.mockResolvedValueOnce(member({ type: "portal" }))
      expect(await t.service.setMemberRoles("u-owner", "org-1", "m-sara", { roleIds: [] })).toMatchObject({
        error: "ROLE_MEMBER_NOT_ASSIGNABLE",
      })
      t.repository.findMember.mockResolvedValueOnce(member({ isActive: false }))
      expect(await t.service.setMemberRoles("u-owner", "org-1", "m-sara", { roleIds: [] })).toMatchObject({
        error: "ROLE_MEMBER_NOT_ASSIGNABLE",
      })
    })

    it("fails when a role is unknown or belongs to another organization", async () => {
      t.repository.findVisibleByIds.mockResolvedValue([role({ id: "a" })])
      const res = await t.service.setMemberRoles("u-owner", "org-1", "m-sara", { roleIds: ["a", "b"] })
      expect(res).toMatchObject({ success: false, error: "ROLE_NOT_FOUND" })
    })

    it("owners assign freely; only the diff is written; cache is invalidated and audited", async () => {
      t.repository.listMemberRoles.mockResolvedValue([role({ id: "keep" }), role({ id: "drop" })])
      const res = await t.service.setMemberRoles("u-owner", "org-1", "m-sara", { roleIds: ["keep", "new", "new"] })
      expect(res).toMatchObject({ success: true })
      expect(t.repository.applyMemberRoles).toHaveBeenCalledWith(
        { orgId: "org-1", orgUserId: "m-sara", add: ["new"], remove: ["drop"], assignedByUserId: "u-owner" },
        expect.anything()
      )
      expect(t.resolver.invalidateMember).toHaveBeenCalledWith("m-sara")
      expect(t.activityLog.log).toHaveBeenCalledWith(expect.objectContaining({ action: "organization_user.roles_changed" }))
    })

    it("is a no-op when nothing changes", async () => {
      t.repository.listMemberRoles.mockResolvedValue([role({ id: "keep" })])
      await t.service.setMemberRoles("u-owner", "org-1", "m-sara", { roleIds: ["keep"] })
      expect(t.repository.applyMemberRoles).not.toHaveBeenCalled()
      expect(t.resolver.invalidateMember).not.toHaveBeenCalled()
    })

    describe("privilege escalation", () => {
      const manager: EffectivePermissions = {
        kind: "member",
        orgUserId: "m-mgr",
        statements: [allow("role", "assign"), allow("role", "read")],
      }
      beforeEach(() => t.resolver.resolve.mockResolvedValue(manager))

      it("a manager cannot grant a role with permissions they do not hold", async () => {
        t.repository.listStatementsForRoles.mockResolvedValue(new Map([["admin", [allow("*", "*")]]]))
        const res = await t.service.setMemberRoles("u-mgr", "org-1", "m-sara", { roleIds: ["admin"] })
        expect(res).toMatchObject({ success: false, error: "ROLE_ESCALATION_NOT_ALLOWED", msg: ESCALATION_MSG })
        expect(t.repository.applyMemberRoles).not.toHaveBeenCalled()
      })

      it("a manager can grant a role fully covered by their own permissions", async () => {
        t.repository.listStatementsForRoles.mockResolvedValue(new Map([["reader", [allow("role", "read")]]]))
        const res = await t.service.setMemberRoles("u-mgr", "org-1", "m-sara", { roleIds: ["reader"] })
        expect(res).toMatchObject({ success: true })
      })

      it("a non-owner cannot change their own roles", async () => {
        t.repository.findMember.mockResolvedValue(member({ id: "m-mgr", userId: "u-mgr" }))
        t.repository.listStatementsForRoles.mockResolvedValue(new Map([["reader", [allow("role", "read")]]]))
        const res = await t.service.setMemberRoles("u-mgr", "org-1", "m-mgr", { roleIds: ["reader"] })
        expect(res).toMatchObject({ success: false, error: "ROLE_ESCALATION_NOT_ALLOWED", msg: ESCALATION_MSG })
      })
    })
  })

  /*
   * #2136: writing a role's statements is itself a grant, and that path had no guard. `grantsAll`
   * was asked only when an existing role was handed to somebody, so a holder of `update:role` could
   * rewrite a role into `*:*`, and an administrator could drop a DENY it was carrying by replacing
   * the statements of a custom role it holds.
   */
  describe("minting statements through create/update (#2136)", () => {
    const wildcard = allow("*", "*")
    const denyOrganizationDelete: PermissionStatement = {
      effect: "deny",
      resource: "organization" as PermissionStatement["resource"],
      action: "delete" as PermissionStatement["action"],
      resourceId: "*",
    }
    const actorWith = (statements: PermissionStatement[]): EffectivePermissions => ({
      kind: "member",
      orgUserId: "m-actor",
      statements,
    })

    it("create refuses a statement the actor does not hold", async () => {
      t.resolver.resolve.mockResolvedValue(actorWith([allow("role", "update")]))
      const res = await t.service.create("u-actor", "org-1", {
        name: "Sneaky",
        permissions: [wildcard],
      })
      expect(res).toMatchObject({ success: false, error: "ROLE_ESCALATION_NOT_ALLOWED", msg: ESCALATION_MSG })
      expect(t.repository.insertRole).not.toHaveBeenCalled()
      expect(t.repository.replaceStatements).not.toHaveBeenCalled()
    })

    it("create still allows a statement the actor holds", async () => {
      t.resolver.resolve.mockResolvedValue(actorWith([allow("role", "read")]))
      t.repository.insertRole.mockResolvedValue({ ok: true, row: role() })
      const res = await t.service.create("u-actor", "org-1", {
        name: "Reader",
        permissions: [allow("role", "read")],
      })
      expect(res).toMatchObject({ success: true })
    })

    it("a narrow update:role holder cannot edit a held role to *:*", async () => {
      const held = role({ id: "role-held" })
      t.resolver.resolve.mockResolvedValue(
        actorWith([allow("role", "update"), allow("role", "read")])
      )
      t.repository.findVisibleById.mockResolvedValue(held)
      t.repository.listStatements.mockResolvedValue([allow("role", "read")])
      t.repository.findMembership.mockResolvedValue(member({ id: "m-actor", userId: "u-actor" }))
      t.repository.listMemberRoles.mockResolvedValue([held])
      const res = await t.service.update("u-actor", "org-1", "role-held", {
        permissions: [wildcard],
      })
      expect(res).toMatchObject({ success: false, error: "ROLE_ESCALATION_NOT_ALLOWED", msg: ESCALATION_MSG })
      expect(t.repository.replaceStatements).not.toHaveBeenCalled()
    })

    it("an administrator cannot shed its organization:delete deny through a role it holds", async () => {
      const held = role({ id: "role-custom" })
      t.resolver.resolve.mockResolvedValue(
        actorWith([wildcard, denyOrganizationDelete])
      )
      t.repository.findVisibleById.mockResolvedValue(held)
      t.repository.listStatements.mockResolvedValue([wildcard, denyOrganizationDelete])
      t.repository.findMembership.mockResolvedValue(member({ id: "m-actor", userId: "u-actor" }))
      t.repository.listMemberRoles.mockResolvedValue([held])
      // replaceStatements rewrites the whole set, so keeping only the allow IS the shed.
      const res = await t.service.update("u-actor", "org-1", "role-custom", {
        permissions: [wildcard],
      })
      expect(res).toMatchObject({ success: false, error: "ROLE_ESCALATION_NOT_ALLOWED", msg: ESCALATION_MSG })
      expect(t.repository.replaceStatements).not.toHaveBeenCalled()
    })

    it("a non-holder with update:role cannot add a statement beyond its own grants", async () => {
      t.resolver.resolve.mockResolvedValue(actorWith([allow("role", "update")]))
      t.repository.findVisibleById.mockResolvedValue(role({ id: "role-other" }))
      t.repository.listStatements.mockResolvedValue([allow("role", "read")])
      t.repository.findMembership.mockResolvedValue(member({ id: "m-actor", userId: "u-actor" }))
      t.repository.listMemberRoles.mockResolvedValue([])
      const res = await t.service.update("u-actor", "org-1", "role-other", {
        permissions: [allow("role", "read"), wildcard],
      })
      expect(res).toMatchObject({ success: false, error: "ROLE_ESCALATION_NOT_ALLOWED", msg: ESCALATION_MSG })
      expect(t.repository.replaceStatements).not.toHaveBeenCalled()
    })

    it("a non-holder may still edit a role within its own grants", async () => {
      t.resolver.resolve.mockResolvedValue(actorWith([allow("role", "update")]))
      t.repository.findVisibleById.mockResolvedValue(role({ id: "role-other" }))
      t.repository.listStatements.mockResolvedValue([])
      t.repository.findMembership.mockResolvedValue(member({ id: "m-actor", userId: "u-actor" }))
      t.repository.listMemberRoles.mockResolvedValue([])
      t.repository.updateRole.mockResolvedValue({ ok: true, row: role({ id: "role-other" }) })
      const res = await t.service.update("u-actor", "org-1", "role-other", {
        permissions: [allow("role", "update")],
      })
      expect(res).toMatchObject({ success: true })
    })

    it("the owner still edits any role", async () => {
      t.repository.findVisibleById.mockResolvedValue(role())
      t.repository.listStatements.mockResolvedValue([allow("role", "read")])
      t.repository.updateRole.mockResolvedValue({ ok: true, row: role() })
      const res = await t.service.update("u-owner", "org-1", "role-1", {
        permissions: [wildcard],
      })
      expect(res).toMatchObject({ success: true })
    })

    describe("assignRole", () => {
      it("refuses a member from another organization", async () => {
        t.repository.findMember.mockResolvedValue(null)
        const res = await t.service.assignRole({
          orgId: "org-1",
          memberId: "m-stranger",
          roleId: "role-1",
        })
        expect(res).toMatchObject({ success: false, error: "ROLE_MEMBER_NOT_FOUND" })
        expect(t.repository.applyMemberRoles).not.toHaveBeenCalled()
      })

      it("refuses a member that is not an active managed member", async () => {
        t.repository.findMember.mockResolvedValue(
          member({ id: "m-portal", type: "portal" })
        )
        const res = await t.service.assignRole({
          orgId: "org-1",
          memberId: "m-portal",
          roleId: "role-1",
        })
        expect(res).toMatchObject({ success: false, error: "ROLE_MEMBER_NOT_ASSIGNABLE" })
        expect(t.repository.applyMemberRoles).not.toHaveBeenCalled()
      })

      it("refuses the owner row", async () => {
        t.repository.findMember.mockResolvedValue(member({ id: "m-owner", type: "owner" }))
        const res = await t.service.assignRole({
          orgId: "org-1",
          memberId: "m-owner",
          roleId: "role-1",
        })
        expect(res).toMatchObject({ success: false, error: "ROLE_MEMBER_NOT_ASSIGNABLE" })
        expect(t.repository.applyMemberRoles).not.toHaveBeenCalled()
      })

      it("refuses a role this organization cannot see", async () => {
        t.repository.findMember.mockResolvedValue(member())
        t.repository.findVisibleById.mockResolvedValue(null)
        const res = await t.service.assignRole({
          orgId: "org-1",
          memberId: "m-sara",
          roleId: "role-elsewhere",
        })
        expect(res).toMatchObject({ success: false, error: "ROLE_NOT_FOUND" })
        expect(t.repository.applyMemberRoles).not.toHaveBeenCalled()
      })

      it("assigns a visible role to an active managed member", async () => {
        t.repository.findMember.mockResolvedValue(member())
        t.repository.findVisibleById.mockResolvedValue(role())
        const res = await t.service.assignRole({
          orgId: "org-1",
          memberId: "m-sara",
          roleId: "role-1",
        })
        expect(res).toMatchObject({ success: true })
        expect(t.repository.applyMemberRoles).toHaveBeenCalledWith({
          orgId: "org-1",
          orgUserId: "m-sara",
          add: ["role-1"],
          remove: [],
          assignedByUserId: null,
        })
      })
    })
  })

  describe("mode access through the role API (SPEC 4.2, 4.7)", () => {
    const modeAllow = (modeId: string): PermissionStatement => ({
      effect: "allow",
      resource: "mode" as PermissionStatement["resource"],
      action: "access" as PermissionStatement["action"],
      resourceId: modeId,
    })

    beforeEach(() => {
      t.repository.findMember.mockResolvedValue(member())
      t.repository.findVisibleByIds.mockImplementation(
        async (_o: string, ids: string[]) => ids.map((id) => role({ id }))
      )
    })

    const catalogWith = (...modeIds: string[]) =>
      ({
        catalog: async () => ({
          entries: modeIds.map((modeId, index) => ({
            applicationKey: "books",
            versionId: "version-1",
            versionNumber: 1,
            isPrimary: index === 0,
            applicationOrder: index + 1,
            modeId,
            labelEn: modeId,
            labelAr: `ar:${modeId}`,
            isDefault: index === 0,
            order: index + 1,
          })),
          retiredModeIds: [],
        }),
      }) satisfies OrganizationModeCatalogSource

    it("accepts a scoped mode grant and a wildcard mode grant", async () => {
      t.repository.insertRole.mockResolvedValue({ ok: true, row: role() })
      const withCatalog = createRoleService({
        repository: t.repository as unknown as RoleRepository,
        resolver: t.resolver as unknown as PermissionResolver,
        features: t.features,
        activityLog: t.activityLog,
        catalog: catalogWith("inventory"),
      })
      const res = await withCatalog.create("u-owner", "org-1", {
        name: "Warehouse",
        permissions: [modeAllow("inventory"), modeAllow("*")],
      })
      expect(res).toMatchObject({ success: true })
      expect(t.repository.replaceStatements).toHaveBeenCalledWith(
        "role-1",
        [modeAllow("inventory"), modeAllow("*")],
        expect.anything()
      )
    })

    it("rejects a mode ID that is not registered", async () => {
      const res = await t.service.create("u-owner", "org-1", {
        name: "Ghost",
        permissions: [modeAllow("warehouse-mode")],
      })
      expect(res).toMatchObject({ success: false, error: "ROLE_INVALID_PERMISSION" })
      expect(JSON.stringify(res)).toContain("unknown_mode")
      expect(t.repository.insertRole).not.toHaveBeenCalled()
    })

    it("rejects a mode id this build knows when the organization has no application assigned (#1192)", async () => {
      // No catalog source wired is the no-application case: an empty catalog, not a failed read.
      const res = await t.service.create("u-owner", "org-1", {
        name: "Ghost",
        permissions: [modeAllow("inventory")],
      })
      expect(res).toMatchObject({ success: false, error: "ROLE_INVALID_PERMISSION" })
      expect(JSON.stringify(res)).toContain("unknown_mode")
      expect(t.repository.insertRole).not.toHaveBeenCalled()
    })

    it("fails closed when the catalog read fails: no registry grant is accepted (#625 slice 4)", async () => {
      t.repository.insertRole.mockResolvedValue({ ok: true, row: role() })
      const withBrokenCatalog = createRoleService({
        repository: t.repository as unknown as RoleRepository,
        resolver: t.resolver as unknown as PermissionResolver,
        features: t.features,
        activityLog: t.activityLog,
        catalog: {
          catalog: async () => {
            throw new Error("catalog read failed")
          },
        },
      })
      const res = await withBrokenCatalog.create("u-owner", "org-1", {
        name: "Warehouse",
        permissions: [modeAllow("inventory")],
      })
      // "inventory" is a registry mode, but the organization's catalog could not be read, so the
      // fixed list must not become grantable truth: the save is refused, nothing is written.
      expect(res).toMatchObject({ success: false, error: "ROLE_INVALID_PERMISSION" })
      expect(JSON.stringify(res)).toContain("unknown_mode")
      expect(t.repository.insertRole).not.toHaveBeenCalled()
    })

    it("accepts a mode id that exists only in the organization's catalog (#1192)", async () => {
      t.repository.insertRole.mockResolvedValue({ ok: true, row: role() })
      const withCatalog = createRoleService({
        repository: t.repository as unknown as RoleRepository,
        resolver: t.resolver as unknown as PermissionResolver,
        features: t.features,
        activityLog: t.activityLog,
        catalog: {
          catalog: async () => ({
            entries: [
              {
                applicationKey: "books",
                versionId: "version-1",
                versionNumber: 1,
                isPrimary: true,
                applicationOrder: 1,
                modeId: "clinic-mode",
                labelEn: "Clinic",
                labelAr: "ar:Clinic",
                isDefault: true,
                order: 1,
              },
            ],
            retiredModeIds: [],
          }),
        },
      })
      const res = await withCatalog.create("u-owner", "org-1", {
        name: "Nurse",
        permissions: [modeAllow("clinic-mode")],
      })
      expect(res).toMatchObject({ success: true })
      expect(t.repository.insertRole).toHaveBeenCalled()
    })

    it("keeps a stored grant on a retired mode valid (#1192, SPEC 4.2 rule 4)", async () => {
      t.repository.insertRole.mockResolvedValue({ ok: true, row: role() })
      const withCatalog = createRoleService({
        repository: t.repository as unknown as RoleRepository,
        resolver: t.resolver as unknown as PermissionResolver,
        features: t.features,
        activityLog: t.activityLog,
        catalog: {
          catalog: async () => ({
            entries: [
              {
                applicationKey: "books",
                versionId: "version-1",
                versionNumber: 2,
                isPrimary: true,
                applicationOrder: 1,
                modeId: "sales",
                labelEn: "Sales",
                labelAr: "ar:Sales",
                isDefault: true,
                order: 1,
              },
            ],
            // The mode is no longer offered, but the role still carries the grant from before.
            retiredModeIds: ["pos"],
          }),
        },
      })
      const res = await withCatalog.create("u-owner", "org-1", {
        name: "Cashier",
        permissions: [modeAllow("sales"), modeAllow("pos")],
      })
      expect(res).toMatchObject({ success: true })
    })

    it("a member holding one mode cannot grant another mode", async () => {
      t.resolver.resolve.mockResolvedValue({
        kind: "member",
        orgUserId: "m-mgr",
        statements: [allow("role", "assign"), allow("role", "read"), modeAllow("inventory")],
      })
      t.repository.listStatementsForRoles.mockResolvedValue(
        new Map([["sales-role", [modeAllow("sales")]]])
      )
      const res = await t.service.setMemberRoles("u-mgr", "org-1", "m-sara", {
        roleIds: ["sales-role"],
      })
      expect(res).toMatchObject({ success: false, error: "ROLE_ESCALATION_NOT_ALLOWED", msg: ESCALATION_MSG })
      expect(t.repository.applyMemberRoles).not.toHaveBeenCalled()
    })

    it("a member holding a wildcard mode grant can hand out any mode", async () => {
      t.resolver.resolve.mockResolvedValue({
        kind: "member",
        orgUserId: "m-mgr",
        statements: [allow("role", "assign"), allow("role", "read"), modeAllow("*")],
      })
      t.repository.listStatementsForRoles.mockResolvedValue(
        new Map([["sales-role", [modeAllow("sales")]]])
      )
      const res = await t.service.setMemberRoles("u-mgr", "org-1", "m-sara", {
        roleIds: ["sales-role"],
      })
      expect(res).toMatchObject({ success: true })
    })
  })

  describe("myPermissions", () => {
    it("reports owners, members and outsiders", async () => {
      t.resolver.resolve.mockResolvedValueOnce({ kind: "owner" })
      expect(await t.service.myPermissions("u1", "org-1")).toMatchObject({ success: true, data: { isOwner: true, statements: [] } })

      t.resolver.resolve.mockResolvedValueOnce({ kind: "member", orgUserId: "m1", statements: [allow("role", "read")] })
      expect(await t.service.myPermissions("u1", "org-1")).toMatchObject({ success: true, data: { isOwner: false } })

      t.resolver.resolve.mockResolvedValueOnce({ kind: "none" })
      expect(await t.service.myPermissions("u1", "org-1")).toMatchObject({ success: false, error: "ROLE_PERMISSION_DENIED" })
    })
  })

  describe("getModeCatalog (#735)", () => {
    const withCatalog = (catalog: OrganizationModeCatalogSource) =>
      createRoleService({
        repository: t.repository as unknown as RoleRepository,
        resolver: t.resolver as unknown as PermissionResolver,
        features: t.features,
        activityLog: t.activityLog,
        catalog,
      })

    it("offers the organization's own modes, with the application that carries each one", async () => {
      const service = withCatalog({
        catalog: async () => ({
          entries: [
            {
              applicationKey: "clinic",
              applicationLabelEn: "Clinic",
              applicationLabelAr: "العيادة",
              versionId: "version-2",
              versionNumber: 2,
              isPrimary: true,
              applicationOrder: 1,
              modeId: "clinic-mode",
              labelEn: "Clinic",
              labelAr: "ar:Clinic",
              isDefault: true,
              order: 1,
            },
          ],
          retiredModeIds: [],
        }),
      })

      const res = await service.getModeCatalog("org-1")
      expect(res).toMatchObject({ success: true, data: { modeSource: "catalog" } })
      if (!res.success) throw new Error("expected ok")
      expect(res.data.modes).toEqual([
        {
          id: "clinic-mode",
          label: { en: "Clinic", ar: "ar:Clinic" },
          isDefault: true,
          applicationKey: "clinic",
          // #735 item 9: the application's own name travels with the row, in both locales.
          applicationLabel: { en: "Clinic", ar: "العيادة" },
          versionNumber: 2,
          order: 1,
        },
      ])
      expect(res.data.retiredModeIds).toEqual([])
    })

    it("answers an empty catalog, not a fallback, when the organization has no application assigned", async () => {
      // The default source is the no-assignment case: an empty catalog is a real answer.
      const res = await t.service.getModeCatalog("org-1")
      expect(res).toMatchObject({ success: true, data: { modeSource: "catalog", modes: [] } })
    })

    it("fails closed marked as a fallback when the catalog read fails: no modes offered (#625 slice 4)", async () => {
      const service = withCatalog({
        catalog: async () => {
          throw new Error("catalog read failed")
        },
      })

      const res = await service.getModeCatalog("org-1")
      expect(res).toMatchObject({ success: true, data: { modeSource: "fallback" } })
      if (!res.success) throw new Error("expected ok")
      // A failed read offers nothing grantable — never this build's registry — while the
      // "fallback" marker keeps it distinct from "this organization has no modes", which is
      // what would strip grants on the next save. Stored statements are left untouched by the
      // editor rendering this payload.
      expect(res.data.modes).toEqual([])
      expect(res.data.retiredModeIds).toEqual([])
    })

    it("returns the retired ids a stored grant may still name, apart from the offered modes", async () => {
      const service = withCatalog({
        catalog: async () => ({
          entries: [
            {
              applicationKey: "clinic",
              versionId: "version-2",
              versionNumber: 2,
              isPrimary: true,
              applicationOrder: 1,
              modeId: "clinic-mode",
              labelEn: "Clinic",
              labelAr: "ar:Clinic",
              isDefault: true,
              order: 1,
            },
          ],
          retiredModeIds: ["old-clinic"],
        }),
      })

      const res = await service.getModeCatalog("org-1")
      if (!res.success) throw new Error("expected ok")
      expect(res.data.retiredModeIds).toEqual(["old-clinic"])
      expect(res.data.modes.map((m) => m.id)).not.toContain("old-clinic")
    })
  })
})
