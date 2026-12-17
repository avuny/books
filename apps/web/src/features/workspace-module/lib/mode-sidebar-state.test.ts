import { describe, expect, it } from "vitest"

import type { ModeWorkspaceResponse } from "../types"
import { modeSidebarState } from "./mode-sidebar-state"

const destination = (key: string, route = `/${key}`) => ({
  key,
  label: `${key} label`,
  icon: "box",
  route,
  permissionKeys: ["read:item"],
})

const response = (
  overrides: Partial<ModeWorkspaceResponse> = {}
): ModeWorkspaceResponse => ({
  orgId: "org-1",
  applications: [],
  globals: [],
  selectedModeId: "sales",
  fallbackApplied: false,
  availableModes: [
    {
      modeId: "sales",
      label: "Sales",
      icon: "box",
      layout: "standard",
      applicationKey: "general-business",
      versionId: "v1",
      isDefault: true,
      sections: [
        {
          key: "documents",
          label: "Documents",
          icon: "box",
          destinations: [
            destination("general.sales-orders", "/sales-orders"),
            destination("general.sales-invoices", "/sales-invoices"),
          ],
        },
        {
          key: "money",
          label: "Money",
          icon: "box",
          destinations: [
            {
              ...destination("general.customer-payments", "/customer-payments"),
              locked: { module: "sales", plan: "Growth" },
            },
          ],
        },
      ],
    },
    {
      modeId: "inventory",
      label: "Inventory",
      icon: "box",
      layout: "standard",
      applicationKey: "general-business",
      versionId: "v1",
      isDefault: false,
      sections: [
        {
          key: "catalog",
          label: "Catalog",
          icon: "box",
          destinations: [destination("general.items", "/items")],
        },
      ],
    },
  ],
  widgets: [],
  version: 1,
  ...overrides,
})

describe("modeSidebarState (#622 slice 2)", () => {
  it("renders the selected mode's sections in response order, unfiltered", () => {
    expect(modeSidebarState(response())).toEqual({
      source: "mode",
      selectedModeId: "sales",
      sections: [
        {
          key: "documents",
          label: "Documents",
          items: [
            {
              key: "general.sales-orders",
              label: "general.sales-orders label",
              route: "/sales-orders",
            },
            {
              key: "general.sales-invoices",
              label: "general.sales-invoices label",
              route: "/sales-invoices",
            },
          ],
        },
        {
          key: "money",
          label: "Money",
          items: [
            {
              key: "general.customer-payments",
              label: "general.customer-payments label",
              route: "/customer-payments",
              locked: { module: "sales", plan: "Growth" },
            },
          ],
        },
      ],
    })
  })

  it("carries a locked destination as signpost data, never dropping it", () => {
    const state = modeSidebarState(response())
    expect(state.source).toBe("mode")
    if (state.source !== "mode") return
    expect(state.sections[1].items[0].locked).toEqual({
      module: "sales",
      plan: "Growth",
    })
  })

  it("falls back to the legacy source with no response (error passed as undefined)", () => {
    expect(modeSidebarState(undefined)).toEqual({ source: "legacy" })
  })

  it("falls back to the legacy source when no mode is available", () => {
    expect(
      modeSidebarState(response({ availableModes: [], selectedModeId: "" }))
    ).toEqual({ source: "legacy" })
  })

  it("still shows the server-selected mode when a fallback was applied", () => {
    const state = modeSidebarState(
      response({ selectedModeId: "inventory", fallbackApplied: true })
    )
    expect(state).toMatchObject({ source: "mode", selectedModeId: "inventory" })
    if (state.source !== "mode") return
    expect(state.sections.map((section) => section.key)).toEqual(["catalog"])
  })

  it("does not re-dedupe or re-sort what the server sent", () => {
    const duplicated = response()
    duplicated.availableModes[0].sections[0].destinations.push(
      destination("general.sales-orders", "/sales-orders")
    )
    const state = modeSidebarState(duplicated)
    if (state.source !== "mode") throw new Error("expected mode source")
    expect(state.sections[0].items.map((item) => item.key)).toEqual([
      "general.sales-orders",
      "general.sales-invoices",
      "general.sales-orders",
    ])
  })

  it("never invents a POS landing when the selected id is not offered (#622 slice 4)", () => {
    const pos = {
      modeId: "pos",
      label: "Point of sale",
      icon: "box",
      layout: "standard",
      applicationKey: "general-business",
      versionId: "v1",
      isDefault: true,
      sections: [
        {
          key: "sell",
          label: "Sell",
          icon: "box",
          destinations: [destination("pos.terminal", "/pos-sales/new")],
        },
      ],
    }
    const state = modeSidebarState(
      response({
        selectedModeId: "retired-mode",
        availableModes: [pos, ...response().availableModes],
      })
    )
    expect(state).toMatchObject({ source: "mode", selectedModeId: "sales" })
    // Explicit server POS selection renders POS sections; POS-only does too.
    expect(
      modeSidebarState(
        response({
          selectedModeId: "pos",
          availableModes: [pos, ...response().availableModes],
        })
      )
    ).toMatchObject({ source: "mode", selectedModeId: "pos" })
    expect(
      modeSidebarState(response({ selectedModeId: "", availableModes: [pos] }))
    ).toMatchObject({ source: "mode", selectedModeId: "pos" })
  })

  it("invents no section the server did not send", () => {
    const state = modeSidebarState(response({ selectedModeId: "inventory" }))
    if (state.source !== "mode") throw new Error("expected mode source")
    expect(state.sections).toHaveLength(1)
    expect(state.sections[0].items).toHaveLength(1)
  })
})
