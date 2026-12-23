import { describe, expect, it } from "vitest"

import type { ModeWorkspaceResponse, WorkspaceMode } from "../types"
import { modeFrameState } from "./mode-frame-state"

const destination = (key: string, route = `/${key}`) => ({
  key,
  label: `${key} label`,
  icon: "box",
  route,
  permissionKeys: ["read:item"],
})

const mode = (overrides: Partial<WorkspaceMode> = {}): WorkspaceMode => ({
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
      destinations: [destination("general.sales-orders", "/sales-orders")],
    },
  ],
  ...overrides,
})

const posMode = (overrides: Partial<WorkspaceMode> = {}): WorkspaceMode =>
  mode({
    modeId: "pos",
    label: "Point of Sale",
    layout: "pos",
    isDefault: false,
    sections: [
      {
        key: "sell",
        label: "Sell",
        icon: "box",
        destinations: [
          destination("pos.terminal", "/pos-sales/new"),
          destination("pos.history", "/pos-sales"),
          {
            ...destination("pos.reports", "/pos-reports"),
            locked: { module: "pos", plan: "Growth" },
          },
        ],
      },
    ],
    ...overrides,
  })

const response = (
  overrides: Partial<ModeWorkspaceResponse> = {}
): ModeWorkspaceResponse => ({
  orgId: "org-1",
  applications: [],
  globals: [],
  selectedModeId: "sales",
  fallbackApplied: false,
  availableModes: [mode(), posMode()],
  widgets: [],
  version: 1,
  ...overrides,
})

describe("modeFrameState (#624 shell slice 1)", () => {
  it("keeps the standard frame with no response (loading, or error as undefined)", () => {
    expect(modeFrameState(undefined)).toEqual({ frame: "standard" })
  })

  it("keeps the standard frame when no mode is available", () => {
    expect(
      modeFrameState(response({ availableModes: [], selectedModeId: "" }))
    ).toEqual({ frame: "standard" })
  })

  it("renders the POS frame for the selected pos-layout mode, sections in response order", () => {
    expect(modeFrameState(response({ selectedModeId: "pos" }))).toEqual({
      frame: "pos",
      modeId: "pos",
      label: "Point of Sale",
      sections: [
        {
          key: "sell",
          label: "Sell",
          items: [
            {
              key: "pos.terminal",
              label: "pos.terminal label",
              route: "/pos-sales/new",
            },
            {
              key: "pos.history",
              label: "pos.history label",
              route: "/pos-sales",
            },
            {
              key: "pos.reports",
              label: "pos.reports label",
              route: "/pos-reports",
              locked: { module: "pos", plan: "Growth" },
            },
          ],
        },
      ],
    })
  })

  it("carries a locked destination as signpost data, never dropping it", () => {
    const state = modeFrameState(response({ selectedModeId: "pos" }))
    if (state.frame !== "pos") throw new Error("expected pos frame")
    expect(state.sections[0].items[2].locked).toEqual({
      module: "pos",
      plan: "Growth",
    })
  })

  it("keeps the standard frame when a standard mode is selected and POS is only offered", () => {
    // Offering the register is not entering it.
    expect(modeFrameState(response())).toEqual({ frame: "standard" })
  })

  it("follows the route-owning mode over the selection, agreeing with the switcher (#1809)", () => {
    // Deep link into the register while a standard mode is selected.
    expect(
      modeFrameState(response(), { kind: "mode", modeId: "pos" })
    ).toMatchObject({
      frame: "pos",
      modeId: "pos",
    })
    // Deep link out of the register to a standard page restores the shell.
    expect(
      modeFrameState(response({ selectedModeId: "pos" }), {
        kind: "mode",
        modeId: "sales",
      })
    ).toEqual({ frame: "standard" })
  })

  it("keeps the standard frame on shell and no-mode routes even when POS is selected (#1866)", () => {
    // The page belongs to no mode, so the register frame must not claim it
    // just because POS is the remembered selection.
    for (const routeState of [{ kind: "shell" }, { kind: "none" }] as const) {
      expect(
        modeFrameState(response({ selectedModeId: "pos" }), routeState)
      ).toEqual({ frame: "standard" })
    }
  })

  it("never invents a POS landing when the selected id is not offered (#622 slice 4)", () => {
    expect(
      modeFrameState(response({ selectedModeId: "retired-mode" }))
    ).toEqual({ frame: "standard" })
    // POS-only still gets its frame: there is no standard mode to prefer.
    expect(
      modeFrameState(
        response({ selectedModeId: "", availableModes: [posMode()] })
      )
    ).toMatchObject({ frame: "pos", modeId: "pos" })
  })

  it("keeps the standard frame for an unknown or missing layout", () => {
    for (const layout of ["kiosk", "", undefined]) {
      const unknown = posMode({ layout: layout as string })
      expect(
        modeFrameState(
          response({ selectedModeId: "pos", availableModes: [mode(), unknown] })
        )
      ).toEqual({ frame: "standard" })
    }
  })

  it("frames a custom-named pos-layout mode: layout, not identity, drives the frame", () => {
    const register = posMode({ modeId: "till", label: "Till" })
    expect(
      modeFrameState(
        response({
          selectedModeId: "till",
          availableModes: [mode(), register],
        })
      )
    ).toMatchObject({ frame: "pos", modeId: "till", label: "Till" })
  })
})
