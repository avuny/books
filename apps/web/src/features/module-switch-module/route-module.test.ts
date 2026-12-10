import { describe, expect, it } from "vitest"

import { PRODUCT_MODULES } from "@avuny/contracts/modules"

import { ROUTE_MODULE, moduleForPath } from "./route-module"

describe("route to module table (#1080)", () => {
  it("names a real product module for every screen", () => {
    for (const [segment, moduleKey] of Object.entries(ROUTE_MODULE)) {
      expect(
        Object.prototype.hasOwnProperty.call(PRODUCT_MODULES, moduleKey),
        `${segment} maps to ${moduleKey}, which is not a product module`
      ).toBe(true)
    }
  })

  it("reads the first segment after the org id", () => {
    const org = "11111111-1111-1111-1111-111111111111"
    expect(moduleForPath(`/organization/${org}/customers`, org)).toBe("sales")
    expect(
      moduleForPath(`/organization/${org}/sales-invoices/abc`, org)
    ).toBe("sales")
    expect(moduleForPath(`/organization/${org}/vendors`, org)).toBe(
      "purchasing"
    )
    expect(
      moduleForPath(`/organization/${org}/inventory-transfers`, org)
    ).toBe("inventory_advanced")
    expect(
      moduleForPath(`/organization/${org}/inventory-transfers/abc`, org)
    ).toBe("inventory_advanced")
  })

  it("leaves an unlisted screen and a foreign org id unguarded", () => {
    const org = "11111111-1111-1111-1111-111111111111"
    const other = "22222222-2222-2222-2222-222222222222"
    // Settings holds the switch itself, so it must never be guarded by its own module.
    expect(moduleForPath(`/organization/${org}/settings/modules`, org)).toBe(
      undefined
    )
    expect(moduleForPath(`/organization/${org}/items`, org)).toBe(undefined)
    expect(moduleForPath(`/organization/${org}/customers`, other)).toBe(
      undefined
    )
    expect(moduleForPath(`/organization/${org}`, org)).toBe(undefined)
  })
})
