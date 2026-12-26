import { describe, expect, it } from "vitest"

import { PRODUCT_MODULES } from "@avuny/contracts/modules"

import { ROUTE_MODULES, modulesForPath } from "./route-module"

const ORG = "11111111-1111-1111-1111-111111111111"
const at = (rest: string) => modulesForPath(`/organization/${ORG}/${rest}`, ORG)

describe("route to module map (#1080, #1251)", () => {
  it("names a real product module for every screen", () => {
    for (const [path, moduleKeys] of Object.entries(ROUTE_MODULES)) {
      expect(moduleKeys.length, `${path} maps to no module`).toBeGreaterThan(0)
      for (const moduleKey of moduleKeys) {
        expect(
          Object.prototype.hasOwnProperty.call(PRODUCT_MODULES, moduleKey),
          `${path} maps to ${moduleKey}, which is not a product module`
        ).toBe(true)
      }
    }
  })

  it("resolves the party screens to the server union, not one side of it", () => {
    // The server gate maps the shared party group to ["sales", "purchasing"]:
    // a sales-only org is served /vendors, a purchasing-only org /customers.
    expect(at("customers")).toEqual(["sales", "purchasing"])
    expect(at("customers/abc")).toEqual(["sales", "purchasing"])
    expect(at("vendors")).toEqual(["sales", "purchasing"])
    // The payment screens are not party screens: the gate gives each one side.
    expect(at("customer-payments")).toEqual(["sales"])
    expect(at("vendor-payments")).toEqual(["purchasing"])
  })

  it("guards the screens the hand-kept table left open", () => {
    expect(at("items")).toEqual(["inventory"])
    expect(at("items/abc")).toEqual(["inventory"])
    expect(at("warehouses")).toEqual(["inventory"])
    expect(at("units")).toEqual(["inventory"])
    expect(at("inventory-adjustments")).toEqual(["inventory"])
    expect(at("inventory-transfers")).toEqual(["inventory_advanced"])
    expect(at("crm/leads")).toEqual(["crm"])
    expect(at("crm/pipeline")).toEqual(["crm"])
    expect(at("hr/employees")).toEqual(["hr_core"])
    expect(at("hr/attendance")).toEqual(["hr_attendance"])
    expect(at("hr/leave")).toEqual(["hr_leave"])
    expect(at("tax")).toEqual(["tax"])
    expect(at("pos-sales")).toEqual(["sales"])
    expect(at("supplier-credit-notes")).toEqual(["purchasing"])
    expect(at("data/import")).toEqual([
      "inventory",
      "sales",
      "purchasing",
      "accounting",
    ])
    expect(at("payment-terms")).toEqual(["purchasing", "sales"])
  })

  it("leaves the read-only journals screen unguarded (#1151)", () => {
    // Journals post while accounting is off; the screen that shows them must not render
    // the locked panel. The accounting screens themselves stay guarded.
    expect(at("journals")).toBeUndefined()
    expect(at("journals/abc")).toBeUndefined()
    expect(at("accounting")).toEqual(["accounting"])
  })

  it("matches on a segment boundary and leaves core screens alone", () => {
    const other = "22222222-2222-2222-2222-222222222222"
    // Settings holds the switch itself, so it must never be guarded by its own module.
    expect(at("settings/modules")).toBeUndefined()
    expect(at("roles")).toBeUndefined()
    expect(at("items-archive")).toBeUndefined()
    expect(
      modulesForPath(`/organization/${ORG}/customers`, other)
    ).toBeUndefined()
    expect(modulesForPath(`/organization/${ORG}`, ORG)).toBeUndefined()
  })

  it("guards every routed screen or names it core", () => {
    // A new screen with no module must fail here, not render unguarded (#1251).
    const core = new Set([
      // Catch-all (#1866): a path no route declares renders the no-mode page,
      // which reads only the workspace mode list — no module screen to guard.
      "$",
      "details",
      "invitations",
      // Read-only journals (#1151): journals post while accounting is off, so this screen
      // stays reachable with the module off. The server still enforces read:accounting and
      // gates every mutating journal route; guarding it here would hide posted journals.
      "journals",
      "role",
      "roles",
      "settings",
      "users",
      "workspace",
      // Redirect to /warehouses, which is guarded.
      "warehouse",
    ])
    const routeFiles = Object.keys(
      import.meta.glob("../../routes/organization/$orgId/**/*.tsx")
    )
    const screens = new Set<string>()
    for (const file of routeFiles) {
      const rest = file
        .split("$orgId/")[1]
        .replace(/\.tsx$/, "")
        .replace(/\/index$/, "")
      const parts = rest.split("/")
      if (parts[0] === "crm" || parts[0] === "hr") {
        if (parts.length > 1) screens.add(`${parts[0]}/${parts[1]}`)
      } else if (parts[0] !== "index" && parts[0] !== "route") {
        screens.add(parts[0])
      }
    }
    const unguarded = [...screens].filter(
      (screen) => !core.has(screen) && !at(screen)
    )
    expect(unguarded).toEqual([])
  })
})
