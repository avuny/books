import { describe, expect, it } from "vitest"
import { APP_MODES } from "../modes/registry.js"
import { MODE_IDS } from "../modes/constants.js"
import { ROLE_MAX_STATEMENTS, PERMISSION_WILDCARD } from "./constants.js"
import {
  findInvalidStatement,
  PERMISSION_ACTIONS,
  PERMISSION_CATALOG,
  PERMISSION_RESOURCES,
} from "./permission-catalog.js"
import {
  canAccess,
  evaluate,
  grantsAll,
  hasPermission,
  parsePermissionKey,
  type PermissionStatement,
} from "./rbac.js"
import { SYSTEM_ROLES } from "./system-roles.js"
import {
  canAccessMode,
  decideModeAccess,
  grantsMode,
  modeAccessRows,
  modeAccessState,
  modeAccessWarnings,
  setModeAccess,
} from "./mode-access.js"

const allowMode = (modeId: string): PermissionStatement => ({
  effect: "allow",
  resource: "mode",
  action: "access",
  resourceId: modeId,
})
const denyMode = (modeId: string): PermissionStatement => ({
  ...allowMode(modeId),
  effect: "deny",
})

const role = (name: string) => {
  const found = SYSTEM_ROLES.find((r) => r.name === name)
  if (!found) throw new Error(`no system role ${name}`)
  return found
}

describe("virtual mode resource (SPEC 4.2)", () => {
  it("is in the catalog, once, scopable, with only the access action", () => {
    const entries = PERMISSION_CATALOG.filter((e) => e.resource === "mode")
    expect(entries).toHaveLength(1)
    const entry = entries[0]!
    expect(entry.actions).toEqual(["access"])
    expect(entry.scopable).toBe(true)
    expect(PERMISSION_RESOURCES).toContain("mode")
    expect(PERMISSION_ACTIONS).toContain("access")
  })

  it("parses access:mode as a real permission key", () => {
    expect(parsePermissionKey("access:mode")).toEqual({
      action: "access",
      resource: "mode",
    })
  })
})

describe("statement validation for mode access", () => {
  it("accepts a registered mode ID, a wildcard and every registered mode", () => {
    expect(findInvalidStatement([allowMode("inventory")])).toBeNull()
    expect(findInvalidStatement([allowMode(PERMISSION_WILDCARD)])).toBeNull()
    for (const id of MODE_IDS)
      expect(findInvalidStatement([allowMode(id)])).toBeNull()
    expect(findInvalidStatement([denyMode("pos")])).toBeNull()
  })

  it("rejects an unknown mode ID against the organization's catalog", () => {
    // #1192: the valid set is the organization's modes, passed in by the caller that loaded them.
    expect(findInvalidStatement([allowMode("nope")], { knownModeIds: MODE_IDS })).toEqual({
      index: 0,
      reason: "unknown_mode",
    })
    // A mode the build has never heard of is valid for the organization that has it.
    expect(findInvalidStatement([allowMode("nope")], { knownModeIds: ["nope"] })).toBeNull()
  })

  it("rejects a malformed mode ID when the caller passes no catalog", () => {
    expect(findInvalidStatement([allowMode("Not A Mode")])).toEqual({
      index: 0,
      reason: "unknown_mode",
    })
  })

  it("rejects access on a business resource and a business action on mode", () => {
    expect(
      findInvalidStatement([
        { resource: "item", action: "access", resourceId: "*" },
      ])
    ).toEqual({ index: 0, reason: "unknown_action" })
    expect(
      findInvalidStatement([
        { resource: "mode", action: "read", resourceId: "*" },
      ])
    ).toEqual({ index: 0, reason: "unknown_action" })
  })
})

describe("evaluation (reused unchanged, SPEC 4.2 rule 5)", () => {
  it("a scoped grant authorizes only that mode", () => {
    const snapshot = { isOwner: false, statements: [allowMode("inventory")] }
    expect(hasPermission(snapshot, "access:mode", "inventory")).toBe(true)
    expect(hasPermission(snapshot, "access:mode", "sales")).toBe(false)
    // a collection-level check (no id) is only satisfied by a wildcard
    expect(hasPermission(snapshot, "access:mode")).toBe(false)
  })

  it("a wildcard grant covers every mode, present and future", () => {
    const snapshot = { isOwner: false, statements: [allowMode("*")] }
    for (const m of APP_MODES)
      expect(hasPermission(snapshot, "access:mode", m.id)).toBe(true)
  })

  it("a deny from any role overrides an allow for the same mode", () => {
    // two roles: one allows inventory and sales, one denies inventory
    const statements = [
      allowMode("inventory"),
      allowMode("sales"),
      denyMode("inventory"),
    ]
    expect(
      evaluate(statements, {
        resource: "mode",
        action: "access",
        resourceId: "inventory",
      })
    ).toBe(false)
    expect(
      evaluate(statements, {
        resource: "mode",
        action: "access",
        resourceId: "sales",
      })
    ).toBe(true)
  })

  it("mode access grants no business permission", () => {
    const snapshot = { isOwner: false, statements: [allowMode("inventory")] }
    expect(hasPermission(snapshot, "read:item")).toBe(false)
    expect(hasPermission(snapshot, "create:sales-order")).toBe(false)
  })

  it("the owner still has implicit access", () => {
    expect(
      canAccess(
        { kind: "owner" },
        { resource: "mode", action: "access", resourceId: "pos" }
      )
    ).toBe(true)
  })
})

describe("escalation guard (SPEC 4.7)", () => {
  const actor = (statements: PermissionStatement[]) => ({
    kind: "member" as const,
    orgUserId: "u1",
    statements,
  })

  it("a single-mode actor cannot grant a wildcard or another mode", () => {
    const inventoryOnly = actor([allowMode("inventory")])
    expect(grantsAll(inventoryOnly, [allowMode("inventory")])).toBe(true)
    expect(grantsAll(inventoryOnly, [allowMode("sales")])).toBe(false)
    expect(grantsAll(inventoryOnly, [allowMode("*")])).toBe(false)
  })

  it("a wildcard actor can grant any mode", () => {
    expect(grantsAll(actor([allowMode("*")]), [allowMode("sales")])).toBe(true)
  })

  it("a business-only actor cannot grant mode access", () => {
    const businessOnly = actor([
      { effect: "allow", resource: "item", action: "read", resourceId: "*" },
    ])
    expect(grantsAll(businessOnly, [allowMode("inventory")])).toBe(false)
  })
})

describe("system roles (SPEC 4.6)", () => {
  it("Administrator keeps its wildcard, which covers mode access", () => {
    const admin = role("Administrator")
    expect(admin.statements).toContainEqual({
      effect: "allow",
      resource: "*",
      action: "*",
      resourceId: "*",
    })
    const snapshot = { isOwner: false, statements: [...admin.statements] }
    for (const m of APP_MODES)
      expect(hasPermission(snapshot, "access:mode", m.id)).toBe(true)
  })

  it("Viewer gets mode access from the registry, without POS or planned modes", () => {
    const viewer = role("Viewer")
    const granted = viewer.statements
      .filter((s) => s.resource === "mode" && s.effect === "allow")
      .map((s) => s.resourceId)
      .sort()
    const expected = APP_MODES.filter(
      (m) =>
        m.viewerDefaultAccess &&
        m.status !== "planned" &&
        m.status !== "retired"
    )
      .map((m) => m.id)
      .sort()
    expect(granted).toEqual(expected)
    expect(granted).not.toContain("pos")
    expect(granted).not.toContain("accounting") // planned: no web page yet
    expect(viewer.statements.length).toBeLessThanOrEqual(ROLE_MAX_STATEMENTS)
  })

  it("Viewer keeps its read-only business rights and gains no write", () => {
    const snapshot = {
      isOwner: false,
      statements: [...role("Viewer").statements],
    }
    expect(hasPermission(snapshot, "read:item")).toBe(true)
    // every resource with a list action is still listable for Viewer
    for (const e of PERMISSION_CATALOG.filter(
      (x) => x.resource !== "mode" && x.actions.includes("list")
    ))
      expect(
        hasPermission(snapshot, `list:${e.resource.replace(/_/g, "-")}`),
        `list:${e.resource}`
      ).toBe(true)
    expect(hasPermission(snapshot, "create:item")).toBe(false)
    expect(hasPermission(snapshot, "update:organization-user")).toBe(false)
  })

  it("Team manager stays Core-focused with no mode grants", () => {
    expect(
      role("Team manager").statements.some((s) => s.resource === "mode")
    ).toBe(false)
  })
})

describe("role editor helpers (P2-05, P2-07)", () => {
  const statements = (...list: PermissionStatement[]) => list

  it("reports inherit when the role says nothing about a mode", () => {
    expect(modeAccessState(statements(), "inventory")).toBe("inherit")
  })

  it("distinguishes scoped and wildcard grants, and lets deny win", () => {
    expect(
      modeAccessState(statements(allowMode("inventory")), "inventory")
    ).toBe("allow")
    expect(modeAccessState(statements(allowMode("*")), "inventory")).toBe(
      "wildcard-allow"
    )
    expect(modeAccessState(statements(denyMode("*")), "inventory")).toBe(
      "wildcard-deny"
    )
    expect(
      modeAccessState(
        statements(allowMode("*"), denyMode("inventory")),
        "inventory"
      )
    ).toBe("deny")
    // a wildcard deny beats a scoped allow, because evaluate() is deny-wins across the whole set
    expect(
      modeAccessState(
        statements(denyMode("*"), allowMode("inventory")),
        "inventory"
      )
    ).toBe("wildcard-deny")
    expect(
      grantsMode(
        modeAccessState(
          statements(denyMode("*"), allowMode("inventory")),
          "inventory"
        )
      )
    ).toBe(false)
  })

  it("has one row per mode the organization offers, in catalog order", () => {
    const rows = modeAccessRows(statements(allowMode("sales")), APP_MODES)
    expect(rows.map((r) => r.modeId)).toEqual(APP_MODES.map((m) => m.id))
    expect(rows.find((r) => r.modeId === "sales")!.state).toBe("allow")
  })

  it("warns when a role opens a mode whose pages it could not open anyway", () => {
    const warnings = modeAccessWarnings(statements(allowMode("inventory")), APP_MODES)
    expect(warnings).toContainEqual({
      code: "mode_without_destination",
      modeId: "inventory",
    })
  })

  it("stays quiet when the role opens a mode and can open one of its pages", () => {
    const warnings = modeAccessWarnings(
      statements(allowMode("inventory"), {
        effect: "allow",
        resource: "item",
        action: "read",
        resourceId: "*",
      }),
      APP_MODES
    )
    expect(warnings).toEqual([])
  })

  it("warns when a role can open a page but not the mode that contains it", () => {
    const warnings = modeAccessWarnings(
      statements({
        effect: "allow",
        resource: "item",
        action: "read",
        resourceId: "*",
      }),
      APP_MODES
    )
    expect(warnings).toContainEqual({
      code: "permission_without_mode",
      modeId: "inventory",
      permissionKey: "read:item",
    })
  })

  it("sets one mode without touching the others, and inherit removes it", () => {
    const start = statements(allowMode("sales"), allowMode("inventory"))
    const denied = setModeAccess(start, "inventory", "deny")
    expect(modeAccessState(denied, "inventory")).toBe("deny")
    expect(modeAccessState(denied, "sales")).toBe("allow")
    const inherited = setModeAccess(denied, "inventory", "inherit")
    expect(modeAccessState(inherited, "inventory")).toBe("inherit")
    expect(modeAccessState(inherited, "sales")).toBe("allow")
  })
})

/**
 * #735 slice 1: a member holding only global system roles reaches the modes this organization's
 * applications publish, and nothing else changes. The default is the narrow one — deny still wins,
 * an explicit allow is untouched, and a member holding any custom role gets nothing inferred.
 */
describe("global system-role mode discovery (#735)", () => {
  const catalog = ["inventory", "sales", "clinic-mode"]
  const allow = (modeId: string): PermissionStatement => ({
    effect: "allow",
    resource: "mode",
    action: "access",
    resourceId: modeId,
  })
  const deny = (modeId: string): PermissionStatement => ({
    effect: "deny",
    resource: "mode",
    action: "access",
    resourceId: modeId,
  })

  it("opens a catalog mode the statements never name, for a system-role-only member", () => {
    expect(
      decideModeAccess([allow("inventory")], "clinic-mode", {
        catalogModeIds: catalog,
        onlySystemRoles: true,
      })
    ).toEqual({ allowed: true, source: "system-role-default" })
  })

  it("grants nothing for a mode the organization does not offer", () => {
    expect(
      decideModeAccess([], "clinic-mode", {
        catalogModeIds: ["inventory"],
        onlySystemRoles: true,
      })
    ).toEqual({ allowed: false, source: "none" })
  })

  it("infers nothing for a member holding a custom role", () => {
    expect(
      decideModeAccess([], "clinic-mode", {
        catalogModeIds: catalog,
        onlySystemRoles: false,
      })
    ).toEqual({ allowed: false, source: "none" })
  })

  it("a scoped deny beats the default, and so does a wildcard deny", () => {
    expect(
      decideModeAccess([deny("clinic-mode")], "clinic-mode", {
        catalogModeIds: catalog,
        onlySystemRoles: true,
      })
    ).toEqual({ allowed: false, source: "explicit" })
    expect(
      decideModeAccess([deny(PERMISSION_WILDCARD)], "clinic-mode", {
        catalogModeIds: catalog,
        onlySystemRoles: true,
      })
    ).toEqual({ allowed: false, source: "explicit" })
  })

  it("an explicit allow keeps its answer and its source", () => {
    expect(
      decideModeAccess([allow("inventory")], "inventory", {
        catalogModeIds: catalog,
        onlySystemRoles: false,
      })
    ).toEqual({ allowed: true, source: "explicit" })
  })

  it("owners stay implicit full access, strangers stay refused", () => {
    expect(canAccessMode({ kind: "owner" }, "clinic-mode", catalog)).toBe(true)
    expect(canAccessMode({ kind: "none" }, "inventory", catalog)).toBe(false)
    expect(
      canAccessMode(
        { kind: "member", orgUserId: "m1", statements: [], onlySystemRoles: true },
        "clinic-mode",
        catalog
      )
    ).toBe(true)
    expect(
      canAccessMode(
        { kind: "member", orgUserId: "m1", statements: [] },
        "clinic-mode",
        catalog
      )
    ).toBe(false)
  })

  it("the default grants no business permission", () => {
    // The mode opens; the destination inside it still needs its own resource permission.
    const statements = [allow("clinic-mode")]
    const decision = decideModeAccess(statements, "clinic-mode", {
      catalogModeIds: catalog,
      onlySystemRoles: true,
    })
    expect(decision.allowed).toBe(true)
    expect(
      evaluate(statements, {
        action: "read",
        resource: "leave_request",
        resourceId: PERMISSION_WILDCARD,
      })
    ).toBe(false)
    expect(hasPermission({ isOwner: false, statements }, "read:leave-request")).toBe(false)
  })
})
