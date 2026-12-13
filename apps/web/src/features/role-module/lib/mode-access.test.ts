import { describe, expect, it } from "vitest"

import type { PermissionStatement } from "@avuny/contracts"

import { setModeAccess } from "./mode-access"

const stmt = (
  effect: "allow" | "deny",
  resource: string,
  action: string,
  resourceId = "*"
): PermissionStatement => ({ effect, resource, action, resourceId }) as PermissionStatement

const base: PermissionStatement[] = [
  stmt("allow", "warehouse", "read"),
  stmt("allow", "mode", "access", "inventory"),
  stmt("allow", "mode", "access", "sales"),
  stmt("deny", "mode", "access", "*"),
  stmt("allow", "item", "write"),
]

describe("setModeAccess (#735 step b)", () => {
  it("replaces a mode's statement instead of adding a second one", () => {
    const out = setModeAccess(base, "inventory", "deny")
    const mine = out.filter((s) => s.resource === "mode" && s.resourceId === "inventory")
    expect(mine).toEqual([{ effect: "deny", resource: "mode", action: "access", resourceId: "inventory" }])
    expect(out).toHaveLength(base.length)
  })

  it("leaves every other statement, including the wildcard, untouched and in order", () => {
    const out = setModeAccess(base, "inventory", "inherit")
    expect(out).toEqual([
      stmt("allow", "warehouse", "read"),
      stmt("allow", "mode", "access", "sales"),
      stmt("deny", "mode", "access", "*"),
      stmt("allow", "item", "write"),
    ])
  })

  it("inherit removes only that mode's statements and adds nothing", () => {
    const out = setModeAccess(base, "sales", "inherit")
    expect(out.some((s) => s.resource === "mode" && s.resourceId === "sales")).toBe(false)
    expect(out).toHaveLength(base.length - 1)
  })

  it("allow on a mode with no statement appends exactly one", () => {
    const out = setModeAccess(base, "accounting", "allow")
    expect(out).toHaveLength(base.length + 1)
    expect(out.filter((s) => s.resourceId === "accounting")).toHaveLength(1)
  })

  it("does not mutate the input list", () => {
    const copy = JSON.parse(JSON.stringify(base))
    setModeAccess(base, "inventory", "inherit")
    expect(base).toEqual(copy)
  })
})
