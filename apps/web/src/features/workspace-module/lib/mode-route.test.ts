import { describe, expect, it } from "vitest"

import type { ModeWorkspaceResponse } from "../types"
import { modeIdForRoute, orgRelativePath } from "./mode-route"
import { modeSidebarState } from "./mode-sidebar-state"
import { modeSwitcherState } from "./mode-switcher-state"

const destination = (key: string, route: string, locked = false) => ({
  key,
  label: `${key} label`,
  icon: "box",
  route,
  permissionKeys: ["read:item"],
  ...(locked ? { locked: { module: "sales", plan: "Growth" } } : {}),
})

const mode = (
  modeId: string,
  label: string,
  destinations: ReturnType<typeof destination>[]
) => ({
  modeId,
  label,
  icon: "box",
  layout: "standard" as const,
  applicationKey: "general-business",
  versionId: "v1",
  isDefault: modeId === "inventory",
  sections: [
    {
      key: `${modeId}-main`,
      label: `${label} main`,
      icon: "box",
      destinations,
    },
  ],
})

// The #1809 shape: the member's remembered mode is Inventory, the deep link is
// Customers, which only Sales contains.
const response = (
  overrides: Partial<ModeWorkspaceResponse> = {}
): ModeWorkspaceResponse => ({
  orgId: "org-1",
  applications: [],
  globals: [],
  selectedModeId: "inventory",
  fallbackApplied: false,
  availableModes: [
    mode("inventory", "Inventory", [
      destination("general.items", "/items"),
      destination("general.warehouses", "/warehouses"),
    ]),
    mode("sales", "Sales", [
      destination("sales.customers", "/customers"),
      destination("general.sales-orders", "/sales-orders"),
    ]),
  ],
  widgets: [],
  version: 1,
  ...overrides,
})

describe("modeIdForRoute (#1809)", () => {
  it("names the mode that owns a deep-linked route in another mode", () => {
    expect(modeIdForRoute(response(), "/customers")).toBe("sales")
  })

  it("owns nested routes under a destination", () => {
    expect(modeIdForRoute(response(), "/customers/123")).toBe("sales")
  })

  it("keeps the selected mode when it also owns the route", () => {
    const shared = response({
      availableModes: [
        mode("inventory", "Inventory", [
          destination("general.items", "/items"),
        ]),
        mode("sales", "Sales", [destination("sales.items", "/items")]),
      ],
    })
    expect(modeIdForRoute(shared, "/items")).toBe("inventory")
  })

  it("matches on a segment boundary, never a string prefix", () => {
    expect(modeIdForRoute(response(), "/items-archive")).toBeUndefined()
  })

  it("returns undefined for a route in no mode", () => {
    expect(modeIdForRoute(response(), "/settings")).toBeUndefined()
    expect(modeIdForRoute(response(), "/workspace")).toBeUndefined()
    expect(modeIdForRoute(response(), "/")).toBeUndefined()
    expect(modeIdForRoute(undefined, "/customers")).toBeUndefined()
  })

  it("prefers the longest matching destination route", () => {
    const nested = response({
      availableModes: [
        mode("inventory", "Inventory", [
          destination("general.sales", "/sales"),
        ]),
        mode("sales", "Sales", [
          destination("general.sales-orders", "/sales/orders"),
        ]),
      ],
    })
    expect(modeIdForRoute(nested, "/sales/orders/9")).toBe("sales")
  })

  it("never lets a locked signpost claim ownership over an unlocked page", () => {
    const lockedFirst = response({
      availableModes: [
        mode("inventory", "Inventory", [
          destination("sales.customers", "/customers", true),
        ]),
        mode("sales", "Sales", [destination("sales.customers", "/customers")]),
      ],
    })
    expect(modeIdForRoute(lockedFirst, "/customers")).toBe("sales")
  })
})

describe("orgRelativePath (#1809)", () => {
  it("strips the organization prefix", () => {
    expect(orgRelativePath("/organization/org-1/customers", "org-1")).toBe(
      "/customers"
    )
    expect(orgRelativePath("/organization/org-1", "org-1")).toBe("/")
  })

  it("returns undefined outside this organization's shell", () => {
    expect(
      orgRelativePath("/organization/other/customers", "org-1")
    ).toBeUndefined()
    expect(orgRelativePath("/login", "org-1")).toBeUndefined()
  })
})

describe("shell state follows the route (#1809)", () => {
  it("switcher and sidebar both show Sales on a Customers deep link", () => {
    const data = response()
    const routeModeId = modeIdForRoute(data, "/customers")

    const switcher = modeSwitcherState(data, routeModeId)
    expect(switcher.visible).toBe(true)
    if (switcher.visible) {
      expect(switcher.selectedModeId).toBe("sales")
      expect(switcher.selectedLabel).toBe("Sales")
    }

    const sidebar = modeSidebarState(data, routeModeId)
    expect(sidebar.source).toBe("mode")
    if (sidebar.source === "mode") {
      expect(sidebar.selectedModeId).toBe("sales")
      expect(
        sidebar.sections.flatMap((section) =>
          section.items.map((item) => item.route)
        )
      ).toContain("/customers")
    }
  })

  it("without a route mode the server selection stands, as before", () => {
    const data = response()
    const switcher = modeSwitcherState(data, modeIdForRoute(data, "/settings"))
    expect(switcher.visible && switcher.selectedModeId).toBe("inventory")
    const sidebar = modeSidebarState(data, undefined)
    expect(sidebar.source === "mode" && sidebar.selectedModeId).toBe(
      "inventory"
    )
  })
})
