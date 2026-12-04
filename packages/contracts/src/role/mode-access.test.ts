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

  it("rejects an unknown mode ID", () => {
    expect(findInvalidStatement([allowMode("nope")])).toEqual({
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
