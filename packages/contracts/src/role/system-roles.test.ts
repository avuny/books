import { describe, expect, it } from "vitest"
import { PERMISSION_CATALOG } from "./permission-catalog.js"
import { SYSTEM_ROLES } from "./system-roles.js"

const viewer = SYSTEM_ROLES.find((r) => r.name === "Viewer")!
const has = (resource: string, action: string) =>
  viewer.statements.some(
    (s) =>
      s.effect === "allow" && s.resource === resource && s.action === action
  )

describe("Viewer system role", () => {
  it("can list every resource that has a list action", () => {
    for (const e of PERMISSION_CATALOG) {
      if (e.actions.includes("list")) {
        expect(has(e.resource, "list"), `list:${e.resource}`).toBe(true)
      }
    }
  })

  it("is read-only: no write action and no sensitive read", () => {
    const allowed = viewer.statements.filter((s) => s.effect === "allow")
    for (const s of allowed) {
      expect(["read", "list", "access"]).toContain(s.action)
      // `access` is the virtual mode resource only; it never appears on a business resource
      if (s.action === "access") expect(s.resource).toBe("mode")
    }
  })

  it("gets one mode-access grant per mode the registry opens to Viewer", () => {
    const grants = viewer.statements.filter(
      (s) =>
        s.resource === "mode" && s.action === "access" && s.effect === "allow"
    )
    expect(grants.length).toBeGreaterThan(0)
    for (const g of grants) expect(g.resourceId).not.toBe("pos")
  })
})
