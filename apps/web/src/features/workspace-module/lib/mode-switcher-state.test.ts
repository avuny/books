import { describe, expect, it } from "vitest"

import type { ModeWorkspaceResponse } from "../types"
import {
  modeSwitcherState,
  requestedModeFromLocation,
} from "./mode-switcher-state"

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
      sections: [],
    },
    {
      modeId: "inventory",
      label: "Inventory",
      icon: "box",
      layout: "standard",
      applicationKey: "general-business",
      versionId: "v1",
      isDefault: false,
      sections: [],
    },
  ],
  widgets: [],
  version: 1,
  ...overrides,
})

describe("modeSwitcherState (#622 slice 1)", () => {
  it("hides the switcher when there is no response yet", () => {
    expect(modeSwitcherState(undefined)).toEqual({ visible: false })
  })

  it("hides the switcher when the server offers no mode", () => {
    expect(
      modeSwitcherState(response({ availableModes: [], selectedModeId: "" }))
    ).toEqual({
      visible: false,
    })
  })

  it("shows the server-selected mode active, in response order", () => {
    expect(
      modeSwitcherState(response({ selectedModeId: "inventory" }))
    ).toEqual({
      visible: true,
      outsideMode: false,
      selectedModeId: "inventory",
      selectedLabel: "Inventory",
      options: [
        {
          modeId: "sales",
          label: "Sales",
          applicationKey: "general-business",
          active: false,
        },
        {
          modeId: "inventory",
          label: "Inventory",
          applicationKey: "general-business",
          active: true,
        },
      ],
    })
  })

  it("falls back to the first offered mode when the selected id is not offered", () => {
    const state = modeSwitcherState(
      response({ selectedModeId: "retired-mode" })
    )
    expect(state).toMatchObject({ visible: true, selectedModeId: "sales" })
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
      sections: [],
    }
    const state = modeSwitcherState(
      response({
        selectedModeId: "retired-mode",
        availableModes: [pos, ...response().availableModes],
      })
    )
    expect(state).toMatchObject({ visible: true, selectedModeId: "sales" })
    // An explicit server POS selection is shown as selected, and POS-only still shows.
    expect(
      modeSwitcherState(
        response({
          selectedModeId: "pos",
          availableModes: [pos, ...response().availableModes],
        })
      )
    ).toMatchObject({ visible: true, selectedModeId: "pos" })
    expect(
      modeSwitcherState(response({ selectedModeId: "", availableModes: [pos] }))
    ).toMatchObject({ visible: true, selectedModeId: "pos" })
  })
})

describe("modeSwitcherState route state (#1866)", () => {
  it("selects the route-owning mode over the server selection", () => {
    expect(
      modeSwitcherState(response(), { kind: "mode", modeId: "inventory" })
    ).toMatchObject({
      visible: true,
      outsideMode: false,
      selectedModeId: "inventory",
      selectedLabel: "Inventory",
    })
  })

  it.each([{ kind: "shell" } as const, { kind: "none" } as const])(
    "selects nothing outside a mode ($kind), with every option inactive",
    (routeState) => {
      expect(modeSwitcherState(response(), routeState)).toEqual({
        visible: true,
        outsideMode: true,
        selectedModeId: null,
        selectedLabel: null,
        options: [
          {
            modeId: "sales",
            label: "Sales",
            applicationKey: "general-business",
            active: false,
          },
          {
            modeId: "inventory",
            label: "Inventory",
            applicationKey: "general-business",
            active: false,
          },
        ],
      })
    }
  )

  it("still hides with no response or no mode, whatever the route state", () => {
    expect(modeSwitcherState(undefined, { kind: "shell" })).toEqual({
      visible: false,
    })
    expect(
      modeSwitcherState(response({ availableModes: [], selectedModeId: "" }), {
        kind: "none",
      })
    ).toEqual({ visible: false })
  })
})

describe("requestedModeFromLocation (#622 slice 1)", () => {
  it("reads the mode request on the workspace route", () => {
    expect(
      requestedModeFromLocation("/organization/org-1/workspace", {
        mode: "sales",
      })
    ).toBe("sales")
  })

  it("ignores a mode parameter anywhere else", () => {
    expect(
      requestedModeFromLocation("/organization/org-1/items", { mode: "sales" })
    ).toBeUndefined()
  })

  it("asks for nothing when the workspace URL names no mode", () => {
    expect(
      requestedModeFromLocation("/organization/org-1/workspace", {})
    ).toBeUndefined()
    expect(
      requestedModeFromLocation("/organization/org-1/workspace", { mode: "" })
    ).toBeUndefined()
  })
})
