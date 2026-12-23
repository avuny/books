import { describe, expect, it } from "vitest"

import { setModeAccess, type PermissionStatement } from "@avuny/contracts"

/**
 * The screen's expectations of the shared `setModeAccess` (#735 step b).
 *
 * The function itself lives in `@avuny/contracts` and its own suite already covers the state a
 * choice produces. These cases cover what a picker needs on top of that and the shared suite does
 * not assert: that a choice does not grow the list, that everything the picker never displayed
 * survives in order, and that the caller's array is not mutated. They are here so a change to the
 * shared helper cannot quietly start dropping grants this screen does not show.
 */
const stmt = (
  effect: "allow" | "deny",
  resource: string,
  action: string,
  resourceId = "*"
): PermissionStatement =>
  ({ effect, resource, action, resourceId }) as PermissionStatement

const base: PermissionStatement[] = [
  stmt("allow", "warehouse", "read"),
  stmt("allow", "mode", "access", "inventory"),
  stmt("allow", "mode", "access", "sales"),
  stmt("deny", "mode", "access", "*"),
  stmt("allow", "item", "write"),
]

describe("setModeAccess, as the role editor needs it (#735 step b)", () => {
  it("replaces a mode's statement instead of growing the list", () => {
    const out = setModeAccess(base, "inventory", "deny")
    expect(out).toHaveLength(base.length)
    expect(
      out.filter((s) => s.resource === "mode" && s.resourceId === "inventory")
    ).toEqual([
      {
        effect: "deny",
        resource: "mode",
        action: "access",
        resourceId: "inventory",
      },
    ])
  })

  it("carries every statement the picker never showed, in order, wildcard included", () => {
    const out = setModeAccess(base, "inventory", "inherit")
    expect(out).toEqual([
      stmt("allow", "warehouse", "read"),
      stmt("allow", "mode", "access", "sales"),
      stmt("deny", "mode", "access", "*"),
      stmt("allow", "item", "write"),
    ])
  })

  it("appends exactly one statement when the mode had none", () => {
    const out = setModeAccess(base, "accounting", "allow")
    expect(out).toHaveLength(base.length + 1)
    expect(out.filter((s) => s.resourceId === "accounting")).toHaveLength(1)
  })

  it("does not mutate the list it was given", () => {
    const copy = JSON.parse(JSON.stringify(base))
    setModeAccess(base, "inventory", "inherit")
    expect(base).toEqual(copy)
  })
})
