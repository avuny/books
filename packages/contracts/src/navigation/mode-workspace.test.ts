import { describe, expect, it } from "vitest"
import { resolveModeWorkspace, type ModeWorkspaceInput } from "./mode-workspace.js"

const destination = (
  key: string,
  overrides: Partial<ModeWorkspaceInput["applications"][number]["modes"][number]["sections"][number]["destinations"][number]> = {}
) => ({
  key,
  label: key,
  route: "/" + key,
  permissionKeys: ["read:" + key],
  catalogReady: true,
  entitled: true,
  ...overrides,
})

const input = (overrides: Partial<ModeWorkspaceInput> = {}): ModeWorkspaceInput => ({
  orgId: "org-1",
  version: 7,
  applications: [
    {
      applicationKey: "general-business",
      versionId: "v-general-3",
      isPrimary: true,
      modes: [
        {
          modeId: "accounting",
          label: "Accounting",
          isDefault: true,
          sections: [
            {
              key: "money",
              label: "Money",
              destinations: [destination("invoices"), destination("bills")],
            },
          ],
          widgets: [
            { key: "cash", handler: "money.cash", position: 2, permissionKeys: ["read:cash"], catalogReady: true, entitled: true },
            { key: "receivables", handler: "money.receivables", position: 1, permissionKeys: ["read:receivables"], catalogReady: true, entitled: true },
          ],
        },
        {
          modeId: "inventory",
          label: "Inventory",
          isDefault: false,
          sections: [{ key: "stock", label: "Stock", destinations: [destination("items")] }],
          widgets: [],
        },
      ],
    },
    {
      applicationKey: "gym",
      versionId: "v-gym-1",
      isPrimary: false,
      modes: [
        {
          modeId: "memberships",
          label: "Memberships",
          isDefault: true,
          sections: [{ key: "members", label: "Members", destinations: [destination("members")] }],
          widgets: [],
        },
      ],
    },
  ],
  hasPermission: () => true,
  ...overrides,
})

describe("per-mode workspace resolution (P5, #736)", () => {
  it("offers every assigned application's modes and selects the primary application's default", () => {
    const result = resolveModeWorkspace(input())
    expect(result.availableModes.map((mode) => mode.modeId)).toEqual([
      "accounting",
      "inventory",
      "memberships",
    ])
    expect(result.selectedModeId).toBe("accounting")
    expect(result.fallbackApplied).toBe(false)
    expect(result.version).toBe(7)
  })

  it("drops a mode the member cannot access, and never selects it", () => {
    const result = resolveModeWorkspace(
      input({
        requestedModeId: "inventory",
        hasPermission: (key) => key !== "access:mode#inventory",
      })
    )
    expect(result.availableModes.map((mode) => mode.modeId)).toEqual(["accounting", "memberships"])
    expect(result.selectedModeId).toBe("accounting")
    expect(result.fallbackApplied).toBe(true)
  })

  it("falls back to the primary application's default when the requested mode is not available", () => {
    const result = resolveModeWorkspace(input({ requestedModeId: "does-not-exist" }))
    expect(result.selectedModeId).toBe("accounting")
    expect(result.fallbackApplied).toBe(true)
  })

  it("honours an available requested mode without marking a fallback", () => {
    const result = resolveModeWorkspace(input({ requestedModeId: "memberships" }))
    expect(result.selectedModeId).toBe("memberships")
    expect(result.fallbackApplied).toBe(false)
    expect(result.widgets).toEqual([])
  })

  it("filters destinations the catalog dropped, the org is not entitled to, or the member cannot read", () => {
    const base = input()
    const mode = base.applications[0]!.modes[0]!
    mode.sections[0]!.destinations = [
      destination("invoices"),
      destination("bills", { catalogReady: false }),
      destination("payments", { entitled: false }),
      destination("journals", { permissionKeys: ["read:journals"] }),
    ]
    const result = resolveModeWorkspace({
      ...base,
      hasPermission: (key) => key !== "read:journals",
    })
    expect(result.availableModes[0]!.sections[0]!.destinations.map((d) => d.key)).toEqual(["invoices"])
  })

  it("drops a mode whose every destination was filtered out", () => {
    const base = input()
    const mode = base.applications[0]!.modes[1]!
    mode.sections[0]!.destinations = [destination("items", { entitled: false })]
    const result = resolveModeWorkspace(base)
    expect(result.availableModes.map((m) => m.modeId)).toEqual(["accounting", "memberships"])
  })

  it("returns the selected mode's widgets only, ordered by position, filtered like destinations", () => {
    const base = input()
    const mode = base.applications[0]!.modes[0]!
    mode.widgets = [
      { key: "cash", handler: "money.cash", position: 2, permissionKeys: ["read:cash"], catalogReady: true, entitled: true },
      { key: "receivables", handler: "money.receivables", position: 1, permissionKeys: ["read:receivables"], catalogReady: true, entitled: true },
      { key: "retired", handler: "money.retired", position: 0, permissionKeys: [], catalogReady: false, entitled: true },
    ]
    const result = resolveModeWorkspace(base)
    expect(result.widgets.map((w) => w.key)).toEqual(["receivables", "cash"])
    expect(result.widgets.every((w) => w.permissionKeys.length >= 0)).toBe(true)
  })

  it("returns no widgets and an empty selection when nothing is available", () => {
    const result = resolveModeWorkspace(input({ hasPermission: () => false }))
    expect(result.availableModes).toEqual([])
    expect(result.selectedModeId).toBe("")
    expect(result.widgets).toEqual([])
  })
})
