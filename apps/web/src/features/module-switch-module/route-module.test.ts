import { readdirSync } from "node:fs"
import { join } from "node:path"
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
      "details",
      "invitations",
      "role",
      "roles",
      "settings",
      "users",
      "workspace",
      // Redirect to /warehouses, which is guarded.
      "warehouse",
    ])
    const routesDir = join(process.cwd(), "src/routes/organization/$orgId")
    const unguarded: string[] = []
    const check = (rest: string) => {
      if (core.has(rest)) return
      if (!at(rest)) unguarded.push(rest)
    }
    for (const entry of readdirSync(routesDir, { withFileTypes: true })) {
      if (entry.name.startsWith("index.") || entry.name.startsWith("route."))
        continue
      const segment = entry.name.replace(/\.tsx$/, "")
      if (segment === "crm" || segment === "hr") {
        for (const sub of readdirSync(join(routesDir, segment), {
          withFileTypes: true,
        })) {
          if (sub.name.startsWith("index.")) continue
          check(`${segment}/${sub.name.replace(/\.tsx$/, "")}`)
        }
      } else {
        check(segment)
      }
    }
    expect(unguarded).toEqual([])
  })
})
