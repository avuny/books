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
          sortOrder: 0,
          sections: [
            {
              key: "money",
              label: "Money",
              destinations: [destination("invoices"), destination("bills")],
            },
          ],
          widgets: [
            { key: "cash", label: "cash label", description: "cash description", size: "third" as const, handler: "money.cash", position: 2, access: { mode: "all", keys: ["read:cash"] }, catalogReady: true, entitled: true },
            { key: "receivables", label: "receivables label", description: "receivables description", size: "third" as const, handler: "money.receivables", position: 1, access: { mode: "all", keys: ["read:receivables"] }, catalogReady: true, entitled: true },
          ],
        },
        {
          modeId: "inventory",
          label: "Inventory",
          isDefault: false,
          sortOrder: 1,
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
          sortOrder: 0,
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
      { key: "cash", label: "cash label", description: "cash description", size: "third" as const, handler: "money.cash", position: 2, access: { mode: "all", keys: ["read:cash"] }, catalogReady: true, entitled: true },
      { key: "receivables", label: "receivables label", description: "receivables description", size: "third" as const, handler: "money.receivables", position: 1, access: { mode: "all", keys: ["read:receivables"] }, catalogReady: true, entitled: true },
      { key: "retired", label: "retired label", description: "retired description", size: "third" as const, handler: "money.retired", position: 0, access: { mode: "all", keys: [] }, catalogReady: false, entitled: true },
    ]
    const result = resolveModeWorkspace(base)
    expect(result.widgets.map((w) => w.key)).toEqual(["receivables", "cash"])
    expect(result.widgets[0]!.access).toEqual({ mode: "all", keys: ["read:receivables"] })
    expect(result.widgets[0]).toMatchObject({ label: "receivables label", size: "third" })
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

  it("honours a widget's all/any access rule; extra keys never gate visibility", () => {
    const base = input()
    // One destination the stub below grants, so the mode survives and the widgets are what is
    // under test. A destination with no key at all no longer keeps a mode alive: it fails closed.
    base.applications[0]!.modes[0]!.sections[0]!.destinations = [destination("invoices", { permissionKeys: ["read:a"] })]
    base.applications[0]!.modes[0]!.widgets = [
      { key: "any-widget", label: "any-widget label", description: "any-widget description", size: "third" as const, handler: "money.any", position: 0, access: { mode: "any", keys: ["read:a", "read:b"] }, catalogReady: true, entitled: true },
      { key: "all-widget", label: "all-widget label", description: "all-widget description", size: "third" as const, handler: "money.all", position: 1, access: { mode: "all", keys: ["read:a", "read:b"] }, catalogReady: true, entitled: true },
      { key: "extra-widget", label: "extra-widget label", description: "extra-widget description", size: "third" as const, handler: "money.extra", position: 2, access: { mode: "any", keys: ["read:a"], extra: ["read:extra"] }, catalogReady: true, entitled: true },
    ]
    const result = resolveModeWorkspace({
      ...base,
      hasPermission: (key) => key === "read:a" || key === "access:mode#accounting",
    })
    // extra-widget survives without read:extra: extra names optional parts the handler omits,
    // the same reading the data endpoint applies.
    expect(result.widgets.map((w) => w.key)).toEqual(["any-widget", "extra-widget"])
  })

  it("unions two applications deterministically, whatever order the rows arrived in", () => {
    const base = input()
    // Gym also carries an accounting mode (same key, different composition) and arrives first.
    base.applications[1]!.modes.push({
      modeId: "accounting",
      label: "Gym Accounting",
      isDefault: false,
      sortOrder: 0,
      sections: [{ key: "money", label: "Money", destinations: [destination("invoices")] }],
      widgets: [],
    })
    const forward = resolveModeWorkspace(base)
    const reversed = resolveModeWorkspace({ ...base, applications: [...base.applications].reverse() })
    expect(reversed).toEqual(forward)
    // The shared mode is offered once, from the primary application.
    expect(forward.availableModes.map((mode) => mode.modeId)).toEqual([
      "accounting",
      "inventory",
      "memberships",
    ])
    expect(forward.availableModes[0]!.applicationKey).toBe("general-business")
    expect(forward.availableModes[0]!.label).toBe("Accounting")
  })

  it("shows a locked destination as a signpost, still permission-gated", () => {
    const base = input()
    base.applications[0]!.modes[0]!.sections[0]!.destinations = [
      destination("invoices"),
      destination("payroll", { entitled: false, locked: { module: "payroll", plan: "Growth" } }),
    ]
    const result = resolveModeWorkspace(base)
    const destinations = result.availableModes[0]!.sections[0]!.destinations
    expect(destinations.map((d) => d.key)).toEqual(["invoices", "payroll"])
    expect(destinations[1]!.locked).toEqual({ module: "payroll", plan: "Growth" })

    const denied = resolveModeWorkspace({
      ...base,
      hasPermission: (key) => key !== "read:payroll",
    })
    expect(
      denied.availableModes[0]!.sections[0]!.destinations.map((d) => d.key)
    ).toEqual(["invoices"])
  })

  it("marks a fallback when no mode was requested but the primary default is unavailable", () => {
    const result = resolveModeWorkspace(
      input({ hasPermission: (key) => key !== "access:mode#accounting" })
    )
    expect(result.selectedModeId).toBe("inventory")
    expect(result.fallbackApplied).toBe(true)
  })

  it("returns no widgets and an empty selection when nothing is available", () => {
    const result = resolveModeWorkspace(input({ hasPermission: () => false }))
    expect(result.availableModes).toEqual([])
    expect(result.selectedModeId).toBe("")
    expect(result.widgets).toEqual([])
  })
})

describe("a destination that declares no permission key", () => {
  it("is not visible, even to a member who holds every permission", () => {
    const data = input({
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
              sortOrder: 0,
              sections: [
                {
                  key: "money",
                  label: "Money",
                  destinations: [destination("invoices", { permissionKeys: [] })],
                },
              ],
              widgets: [],
            },
          ],
        },
      ],
      hasPermission: () => true,
    })

    // An empty list is a catalog entry that has not declared its keys yet, not a page everyone may
    // open, so the mode has nothing left to offer and is not listed.
    expect(resolveModeWorkspace(data).availableModes).toHaveLength(0)
  })
})

describe("never fall back to POS (#622 slice 4)", () => {
  const posMode = (overrides: { isDefault?: boolean; sortOrder?: number; layout?: "pos" | "standard"; modeId?: string } = {}) => ({
    modeId: overrides.modeId ?? "pos",
    label: "Point of sale",
    layout: overrides.layout ?? ("pos" as const),
    isDefault: overrides.isDefault ?? false,
    sortOrder: overrides.sortOrder ?? 0,
    sections: [{ key: "sell", label: "Sell", destinations: [destination("pos-terminal")] }],
    widgets: [],
  })
  const salesMode = (isDefault = false) => ({
    modeId: "sales",
    label: "Sales",
    isDefault,
    sortOrder: 1,
    sections: [{ key: "main", label: "Main", destinations: [destination("invoices")] }],
    widgets: [],
  })
  const withModes = (modes: ReturnType<typeof posMode | typeof salesMode>[], requestedModeId?: string) =>
    input({
      requestedModeId,
      applications: [
        {
          applicationKey: "general-business",
          versionId: "v1",
          isPrimary: true,
          modes,
        },
      ],
    })

  it("diverts a POS primary default to the next available mode and marks the fallback", () => {
    const result = resolveModeWorkspace(withModes([posMode({ isDefault: true }), salesMode()]))
    expect(result.selectedModeId).toBe("sales")
    expect(result.fallbackApplied).toBe(true)
    // POS stays listed for explicit selection; only fallback landing is refused.
    expect(result.availableModes.map((m) => m.modeId)).toContain("pos")
  })

  it("skips POS sorting first when there is no primary default", () => {
    const result = resolveModeWorkspace(withModes([posMode(), salesMode()]))
    expect(result.selectedModeId).toBe("sales")
    expect(result.fallbackApplied).toBe(true)
  })

  it("diverts a stale requested mode away from a POS default", () => {
    const result = resolveModeWorkspace(
      withModes([posMode({ isDefault: true }), salesMode()], "retired-mode")
    )
    expect(result.selectedModeId).toBe("sales")
    expect(result.fallbackApplied).toBe(true)
  })

  it("honours an explicit POS request without marking a fallback", () => {
    const result = resolveModeWorkspace(withModes([salesMode(true), posMode()], "pos"))
    expect(result.selectedModeId).toBe("pos")
    expect(result.fallbackApplied).toBe(false)
  })

  it("treats the pos id as a register even when no layout was passed", () => {
    const bare = posMode({ isDefault: true })
    delete (bare as { layout?: string }).layout
    const result = resolveModeWorkspace(withModes([bare, salesMode()]))
    expect(result.selectedModeId).toBe("sales")
  })

  it("treats a pos-layout mode under another id as a register", () => {
    const result = resolveModeWorkspace(
      withModes([posMode({ isDefault: true, modeId: "till" }), salesMode()])
    )
    expect(result.selectedModeId).toBe("sales")
    expect(result.fallbackApplied).toBe(true)
  })

  it("still selects POS in a POS-only organization rather than bricking it", () => {
    const result = resolveModeWorkspace(withModes([posMode({ isDefault: true })]))
    expect(result.selectedModeId).toBe("pos")
    expect(result.fallbackApplied).toBe(false)
  })

  it("marks the fallback when a stale request lands in a POS-only organization", () => {
    const result = resolveModeWorkspace(withModes([posMode({ isDefault: true })], "gone"))
    expect(result.selectedModeId).toBe("pos")
    expect(result.fallbackApplied).toBe(true)
  })
})
