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
            { key: "cash", handler: "money.cash", position: 2, access: { mode: "all", keys: ["read:cash"] }, catalogReady: true, entitled: true },
            { key: "receivables", handler: "money.receivables", position: 1, access: { mode: "all", keys: ["read:receivables"] }, catalogReady: true, entitled: true },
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
      { key: "cash", handler: "money.cash", position: 2, access: { mode: "all", keys: ["read:cash"] }, catalogReady: true, entitled: true },
      { key: "receivables", handler: "money.receivables", position: 1, access: { mode: "all", keys: ["read:receivables"] }, catalogReady: true, entitled: true },
      { key: "retired", handler: "money.retired", position: 0, access: { mode: "all", keys: [] }, catalogReady: false, entitled: true },
    ]
    const result = resolveModeWorkspace(base)
    expect(result.widgets.map((w) => w.key)).toEqual(["receivables", "cash"])
    expect(result.widgets[0]!.access).toEqual({ mode: "all", keys: ["read:receivables"] })
  })

  it("opens a destination when any one of its page-opening keys is granted", () => {
    const base = input()
    base.applications[0]!.modes[0]!.sections[0]!.destinations = [
      destination("invoices", { permissionKeys: ["read:invoices", "read:all-invoices"] }),
    ]
    const result = resolveModeWorkspace({
      ...base,
      hasPermission: (key) => key === "read:all-invoices" || key === "access:mode#accounting",
    })
    expect(result.availableModes[0]!.sections[0]!.destinations.map((d) => d.key)).toEqual(["invoices"])
  })

  it("honours a widget's all/any access rule and its extra keys", () => {
    const base = input()
    // One destination with no page-opening key, so the mode survives on the permission stub below.
    base.applications[0]!.modes[0]!.sections[0]!.destinations = [destination("invoices", { permissionKeys: [] })]
    base.applications[0]!.modes[0]!.widgets = [
      { key: "any-widget", handler: "money.any", position: 0, access: { mode: "any", keys: ["read:a", "read:b"] }, catalogReady: true, entitled: true },
      { key: "all-widget", handler: "money.all", position: 1, access: { mode: "all", keys: ["read:a", "read:b"] }, catalogReady: true, entitled: true },
      { key: "extra-widget", handler: "money.extra", position: 2, access: { mode: "any", keys: ["read:a"], extra: ["read:extra"] }, catalogReady: true, entitled: true },
    ]
    const result = resolveModeWorkspace({
      ...base,
      hasPermission: (key) => key === "read:a" || key === "access:mode#accounting",
    })
    expect(result.widgets.map((w) => w.key)).toEqual(["any-widget"])
  })

  it("returns no widgets and an empty selection when nothing is available", () => {
    const result = resolveModeWorkspace(input({ hasPermission: () => false }))
    expect(result.availableModes).toEqual([])
    expect(result.selectedModeId).toBe("")
    expect(result.widgets).toEqual([])
  })
})
