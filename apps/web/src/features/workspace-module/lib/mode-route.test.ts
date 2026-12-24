import { describe, expect, it } from "vitest"

import type { ModeWorkspaceResponse } from "../types"
import {
  defaultLandingMode,
  modeIdForRoute,
  orgRelativePath,
  routeModeState,
} from "./mode-route"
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
// Customers, which only Sales contains. Customers is also a global destination
// here, so a mode owning a route can be shown to win over the global (#1866).
const response = (
  overrides: Partial<ModeWorkspaceResponse> = {}
): ModeWorkspaceResponse => ({
  orgId: "org-1",
  applications: [],
  globals: [
    destination("global.overview", "/"),
    destination("global.settings", "/settings"),
    destination("global.customers", "/customers"),
  ],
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

describe("routeModeState (#1866)", () => {
  it("names the owning mode for a route a mode contains", () => {
    expect(routeModeState(response(), "/customers")).toEqual({
      kind: "mode",
      modeId: "sales",
    })
    expect(routeModeState(response(), "/items/123")).toEqual({
      kind: "mode",
      modeId: "inventory",
    })
  })

  it("lets a mode win over a global destination on the same route", () => {
    // /customers is both a Sales destination and a global in the fixture.
    expect(routeModeState(response(), "/customers/123")).toEqual({
      kind: "mode",
      modeId: "sales",
    })
  })

  it("is shell on a global destination route and everything under it", () => {
    expect(routeModeState(response(), "/settings")).toEqual({ kind: "shell" })
    expect(routeModeState(response(), "/settings/profile")).toEqual({
      kind: "shell",
    })
  })

  it("is shell on the organization root and the workspace itself", () => {
    expect(routeModeState(response(), "/")).toEqual({ kind: "shell" })
    expect(routeModeState(response(), "/workspace")).toEqual({ kind: "shell" })
    // Even with no globals sent at all.
    expect(routeModeState(response({ globals: [] }), "/")).toEqual({
      kind: "shell",
    })
    expect(routeModeState(response({ globals: [] }), "/workspace")).toEqual({
      kind: "shell",
    })
  })

  it("matches a global route on a segment boundary, never a string prefix", () => {
    expect(routeModeState(response(), "/settings-archive")).toEqual({
      kind: "none",
    })
  })

  it("lets a global `/` claim only exactly `/`, not every route under it", () => {
    expect(routeModeState(response(), "/no-such-page")).toEqual({
      kind: "none",
    })
  })

  it("is none for a route in no mode and no global", () => {
    expect(routeModeState(response(), "/items-archive")).toEqual({
      kind: "none",
    })
    expect(routeModeState(response({ globals: [] }), "/settings")).toEqual({
      kind: "none",
    })
  })

  // #624 shell slice 1: entering a pos-layout mode through its workspace URL
  // is entering the register; every other shell landing stays shell (#1866).
  const withPos = (overrides: Partial<ModeWorkspaceResponse> = {}) =>
    response({
      selectedModeId: "pos",
      availableModes: [
        mode("inventory", "Inventory", [
          destination("general.items", "/items"),
        ]),
        {
          ...mode("pos", "Point of Sale", [
            destination("pos.terminal", "/pos-sales/new"),
          ]),
          layout: "pos" as const,
        },
      ],
      ...overrides,
    })

  it("names the pos-layout mode on explicit workspace entry the server honoured", () => {
    expect(routeModeState(withPos(), "/workspace", "pos")).toEqual({
      kind: "mode",
      modeId: "pos",
    })
  })

  it("keeps the workspace shell without an explicit entry, POS selected or not", () => {
    expect(routeModeState(withPos(), "/workspace")).toEqual({ kind: "shell" })
    expect(routeModeState(withPos(), "/workspace", undefined)).toEqual({
      kind: "shell",
    })
  })

  it("names an explicit standard mode the server honoured (#1917)", () => {
    const data = withPos({ selectedModeId: "inventory" })
    expect(routeModeState(data, "/workspace", "inventory")).toEqual({
      kind: "mode",
      modeId: "inventory",
    })
    // The sidebar then shows that mode's sections (catalog included) and the
    // switcher names it, instead of the shell globals / outside-mode state.
    const sidebar = modeSidebarState(
      data,
      routeModeState(data, "/workspace", "inventory")
    )
    expect(sidebar.source).toBe("mode")
    if (sidebar.source === "mode") {
      expect(sidebar.selectedModeId).toBe("inventory")
      expect(
        sidebar.sections.flatMap((section) =>
          section.items.map((item) => item.route)
        )
      ).toContain("/items")
    }
    const switcher = modeSwitcherState(
      data,
      routeModeState(data, "/workspace", "inventory")
    )
    expect(switcher.visible && switcher.outsideMode).toBe(false)
    expect(switcher.visible && switcher.selectedModeId).toBe("inventory")
  })

  it("keeps bare shell routes shell even when a mode is selected (#1866)", () => {
    const data = withPos({ selectedModeId: "inventory" })
    expect(routeModeState(data, "/workspace")).toEqual({ kind: "shell" })
    expect(routeModeState(data, "/")).toEqual({ kind: "shell" })
    expect(routeModeState(data, "/settings", "inventory")).toEqual({
      kind: "shell",
    })
  })

  it("keeps the workspace shell when the server did not honour the explicit POS request", () => {
    expect(
      routeModeState(
        withPos({ selectedModeId: "inventory", fallbackApplied: true }),
        "/workspace",
        "pos"
      )
    ).toEqual({ kind: "shell" })
    expect(
      routeModeState(withPos({ fallbackApplied: true }), "/workspace", "pos")
    ).toEqual({ kind: "shell" })
  })

  it("never lets an explicit POS request claim a shell or no-mode route", () => {
    expect(routeModeState(withPos(), "/settings", "pos")).toEqual({
      kind: "shell",
    })
    expect(routeModeState(withPos(), "/no-such-page", "pos")).toEqual({
      kind: "none",
    })
    expect(routeModeState(withPos(), "/", "pos")).toEqual({ kind: "shell" })
  })

  it("names an explicit pos-layout mode by entry, whatever its id", () => {
    const data = response({
      selectedModeId: "till",
      availableModes: [
        {
          ...mode("till", "Till", [
            destination("pos.terminal", "/pos-sales/new"),
          ]),
          layout: "pos" as const,
        },
      ],
    })
    expect(routeModeState(data, "/workspace", "till")).toEqual({
      kind: "mode",
      modeId: "till",
    })
  })

  it("is undefined with no response, no available mode, or a non-org-relative path", () => {
    expect(routeModeState(undefined, "/customers")).toBeUndefined()
    expect(
      routeModeState(
        response({ availableModes: [], selectedModeId: "" }),
        "/settings"
      )
    ).toBeUndefined()
    expect(routeModeState(response(), "customers")).toBeUndefined()
    expect(routeModeState(response(), "")).toBeUndefined()
  })
})

describe("defaultLandingMode (#1917)", () => {
  it("routes the creation landing into the server-selected default mode", () => {
    expect(defaultLandingMode(response(), true, undefined)).toBe("inventory")
  })

  it("answers only for the landing arrival naming no mode", () => {
    expect(defaultLandingMode(response(), false, undefined)).toBeUndefined()
    expect(defaultLandingMode(response(), true, "sales")).toBeUndefined()
    expect(defaultLandingMode(undefined, true, undefined)).toBeUndefined()
  })

  it("invents no mode when the server selected none available", () => {
    expect(
      defaultLandingMode(
        response({ availableModes: [], selectedModeId: "" }),
        true,
        undefined
      )
    ).toBeUndefined()
    expect(
      defaultLandingMode(
        response({ selectedModeId: "retired" }),
        true,
        undefined
      )
    ).toBeUndefined()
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

describe("shell state follows the route (#1809, #1866)", () => {
  it("switcher and sidebar both show Sales on a Customers deep link", () => {
    const data = response()
    const routeState = routeModeState(data, "/customers")

    const switcher = modeSwitcherState(data, routeState)
    expect(switcher.visible).toBe(true)
    if (switcher.visible) {
      expect(switcher.outsideMode).toBe(false)
      expect(switcher.selectedModeId).toBe("sales")
      expect(switcher.selectedLabel).toBe("Sales")
    }

    const sidebar = modeSidebarState(data, routeState)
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

  it("without a route state the server selection stands, as before", () => {
    const data = response()
    const switcher = modeSwitcherState(data, undefined)
    expect(switcher.visible && switcher.selectedModeId).toBe("inventory")
    expect(switcher.visible && switcher.outsideMode).toBe(false)
    const sidebar = modeSidebarState(data, undefined)
    expect(sidebar.source === "mode" && sidebar.selectedModeId).toBe(
      "inventory"
    )
  })

  it("on a shell route nothing is selected and the sidebar shows the globals", () => {
    const data = response()
    const routeState = routeModeState(data, "/settings")

    const switcher = modeSwitcherState(data, routeState)
    expect(switcher.visible).toBe(true)
    if (switcher.visible) {
      expect(switcher.outsideMode).toBe(true)
      expect(switcher.selectedModeId).toBeNull()
      expect(switcher.selectedLabel).toBeNull()
      expect(switcher.options.every((option) => !option.active)).toBe(true)
    }

    const sidebar = modeSidebarState(data, routeState)
    expect(sidebar.source).toBe("shell")
    if (sidebar.source === "shell") {
      expect(sidebar.items.map((item) => item.route)).toEqual([
        "/",
        "/settings",
        "/customers",
      ])
    }
  })

  it("on a route in no mode nothing is selected and the sidebar shows no mode", () => {
    const data = response()
    const routeState = routeModeState(data, "/no-such-page")

    const switcher = modeSwitcherState(data, routeState)
    expect(switcher.visible).toBe(true)
    if (switcher.visible) {
      expect(switcher.outsideMode).toBe(true)
      expect(switcher.selectedModeId).toBeNull()
      expect(switcher.selectedLabel).toBeNull()
      expect(switcher.options.every((option) => !option.active)).toBe(true)
    }

    expect(modeSidebarState(data, routeState)).toEqual({ source: "none" })
  })
})
