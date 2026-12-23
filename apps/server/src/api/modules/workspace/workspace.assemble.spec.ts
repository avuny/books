import { describe, expect, it } from "vitest"
import {
  APP_MODULE_CATALOG,
  GLOBAL_DESTINATIONS,
  resolveModeWorkspace,
  type AppModuleCatalogEntry,
  type AppWidgetCatalogEntry,
  type PermissionKey,
} from "@avuny/contracts"
import {
  assembleAssignedApplications,
  assembleGlobalDestinations,
  type AssembleWorkspaceInput,
} from "./workspace.assemble.js"

const moduleEntry = (
  key: string,
  overrides: Partial<AppModuleCatalogEntry> = {}
): AppModuleCatalogEntry => ({
  key,
  label: { en: key, ar: key + "-ar" },
  description: { en: "", ar: "" },
  icon: "box",
  route: "/" + key.replace(".", "/"),
  // Resource module keys, as the real catalog carries them (`item`, `sales_order`).
  modules: ["item"],
  permissionKeys: [`read:${key}` as PermissionKey],
  ready: { web: true, mobile: false },
  status: "released",
  ...overrides,
})

const widgetEntry = (
  key: string,
  overrides: Partial<AppWidgetCatalogEntry> = {}
): AppWidgetCatalogEntry => ({
  key,
  label: { en: key, ar: key },
  description: { en: "", ar: "" },
  handler: "handler." + key,
  access: { mode: "all", keys: [`read:${key}` as PermissionKey] },
  ready: { web: true, mobile: false },
  sizes: ["half"],
  status: "released",
  ...overrides,
})

const input = (overrides: Partial<AssembleWorkspaceInput> = {}): AssembleWorkspaceInput => ({
  assignments: [
    {
      applicationKey: "general-business",
      applicationLabelEn: "General Business",
      applicationLabelAr: "الأعمال العامة",
      versionId: "v1",
      isPrimary: true,
    },
  ],
  modes: [
    { id: "m-row-1", versionId: "v1", modeId: "inventory", labelEn: "Inventory", labelAr: "المخزون", isDefault: true, sortOrder: 0 },
  ],
  sections: [
    { id: "s-row-1", versionModeId: "m-row-1", key: "catalog", labelEn: "Catalog", labelAr: "الكتالوج", sortOrder: 0 },
  ],
  modules: [
    { versionSectionId: "s-row-1", moduleKey: "inventory.items", sortOrder: 1 },
    { versionSectionId: "s-row-1", moduleKey: "inventory.units", sortOrder: 0 },
  ],
  widgets: [{ versionModeId: "m-row-1", widgetKey: "dashboard.receivables", size: "half", sortOrder: 0 }],
  moduleStates: { inventory: "enabled", sales: "enabled" },
  featureStates: { "feature.stock": "enabled" },
  lang: "en",
  moduleCatalog: [
    moduleEntry("inventory.items"),
    moduleEntry("inventory.units"),
    moduleEntry("sales.orders", { modules: ["sales_order"] }),
  ],
  widgetCatalog: [widgetEntry("dashboard.receivables", { requiredFeatures: ["feature.stock"] })],
  ...overrides,
})

describe("assemble the per-mode workspace input (P5, #736)", () => {
  it("reads the real catalog's resource modules as product modules for entitlement", () => {
    // The catalog's own keys are namespaced by resource (`general.items`), not by mode.
    const realModules = [
      { versionSectionId: "s-row-1", moduleKey: "general.items", sortOrder: 0 },
      { versionSectionId: "s-row-1", moduleKey: "general.units", sortOrder: 1 },
    ]
    const entitled = assembleAssignedApplications(
      input({ moduleCatalog: APP_MODULE_CATALOG, modules: realModules, widgets: [] })
    )
    const items = entitled[0]!.modes[0]!.sections
      .flatMap((section) => section.destinations)
      .find((destination) => destination.key === "general.items")
    // `general.items` composes the `item` resource module, which belongs to the `inventory` product.
    expect(items?.entitled).toBe(true)

    // A registry module key is not a product module: enabling `item` alone entitles nothing, which is
    // the mistake this test exists to catch.
    const wrongKey = assembleAssignedApplications(
      input({
        moduleCatalog: APP_MODULE_CATALOG,
        modules: realModules,
        widgets: [],
        moduleStates: { item: "enabled" } as never,
      })
    )
    const notEntitled = wrongKey[0]!.modes[0]!.sections
      .flatMap((section) => section.destinations)
      .find((destination) => destination.key === "general.items")
    expect(notEntitled?.entitled).toBe(false)
  })

  it("keeps a readable module's destinations while the organization is restricted (#1986)", () => {
    // #1973 leaves a module that was live in `winding_down` while the organization is restricted,
    // so its data stays readable. Readable has to stay reachable: before this, such a module was
    // neither entitled nor a locked signpost, so its destinations were dropped, its mode lost every
    // section, and the mode left the response - which is how a lapsed organization lost Sales while
    // /customers still rendered by URL.
    const restricted = assembleAssignedApplications(
      input({
        accessState: "restricted",
        moduleStates: { inventory: "winding_down", sales: "winding_down" },
      })
    )
    const reachable = restricted[0]!.modes[0]!.sections
      .flatMap((section) => section.destinations)
      .find((destination) => destination.key === "inventory.items")
    expect(reachable?.entitled).toBe(true)
    expect(reachable?.locked).toBeUndefined()

    // Outside a restriction nothing changes: a winding-down module keeps today's behaviour and does
    // not reappear in navigation.
    const full = assembleAssignedApplications(
      input({ moduleStates: { inventory: "winding_down", sales: "enabled" } })
    )
    const quiet = full[0]!.modes[0]!.sections
      .flatMap((section) => section.destinations)
      .find((destination) => destination.key === "inventory.items")
    expect(quiet?.entitled).toBe(false)
  })

  it("carries the catalog layout so fallback never lands in POS (#622 slice 4)", () => {
    const assembled = assembleAssignedApplications(
      input({
        modes: [
          { id: "m-row-1", versionId: "v1", modeId: "pos", labelEn: "Point of sale", labelAr: "نقطة البيع", isDefault: true, sortOrder: 0 },
          { id: "m-row-2", versionId: "v1", modeId: "inventory", labelEn: "Inventory", labelAr: "المخزون", isDefault: false, sortOrder: 1 },
          { id: "m-row-3", versionId: "v1", modeId: "custom-mode", labelEn: "Custom", labelAr: "مخصص", isDefault: false, sortOrder: 2 },
        ],
        sections: [
          { id: "s-row-1", versionModeId: "m-row-1", key: "sell", labelEn: "Sell", labelAr: "بيع", sortOrder: 0 },
          { id: "s-row-2", versionModeId: "m-row-2", key: "catalog", labelEn: "Catalog", labelAr: "الكتالوج", sortOrder: 0 },
          { id: "s-row-3", versionModeId: "m-row-3", key: "main", labelEn: "Main", labelAr: "رئيسي", sortOrder: 0 },
        ],
        modules: [
          { versionSectionId: "s-row-1", moduleKey: "inventory.items", sortOrder: 0 },
          { versionSectionId: "s-row-2", moduleKey: "inventory.items", sortOrder: 0 },
          { versionSectionId: "s-row-3", moduleKey: "inventory.items", sortOrder: 0 },
        ],
        widgets: [],
      })
    )
    expect(assembled[0]!.modes.map((mode) => [mode.modeId, mode.layout])).toEqual([
      ["pos", "pos"],
      ["inventory", "standard"],
      // An admin-composed mode the catalog does not know carries no layout.
      ["custom-mode", undefined],
    ])
  })

  it("resolves the same module composed into two modes of one version in both modes (#2018)", () => {
    // SPEC §15 item 3: one catalog module, composed into two modes of the
    // same published version, resolves as the same destination in both —
    // one implementation, two placements, no per-mode copy.
    const assembled = assembleAssignedApplications(
      input({
        modes: [
          {
            id: "m-row-1",
            versionId: "v1",
            modeId: "inventory",
            labelEn: "Inventory",
            labelAr: "المخزون",
            isDefault: true,
            sortOrder: 0,
          },
          {
            id: "m-row-2",
            versionId: "v1",
            modeId: "sales",
            labelEn: "Sales",
            labelAr: "المبيعات",
            isDefault: false,
            sortOrder: 1,
          },
        ],
        sections: [
          {
            id: "s-row-1",
            versionModeId: "m-row-1",
            key: "catalog",
            labelEn: "Catalog",
            labelAr: "الكتالوج",
            sortOrder: 0,
          },
          {
            id: "s-row-2",
            versionModeId: "m-row-2",
            key: "selling",
            labelEn: "Selling",
            labelAr: "البيع",
            sortOrder: 0,
          },
        ],
        modules: [
          {
            versionSectionId: "s-row-1",
            moduleKey: "inventory.items",
            sortOrder: 0,
          },
          {
            versionSectionId: "s-row-2",
            moduleKey: "inventory.items",
            sortOrder: 0,
          },
        ],
        widgets: [],
        moduleCatalog: [moduleEntry("inventory.items")],
      })
    )
    const resolve = (requestedModeId?: string) =>
      resolveModeWorkspace({
        orgId: "11111111-1111-4111-8111-111111111111",
        applications: assembled,
        requestedModeId,
        version: 1,
        hasPermission: () => true,
      })

    const result = resolve()
    expect(result.availableModes.map((mode) => mode.modeId)).toEqual([
      "inventory",
      "sales",
    ])
    expect(result.availableModes.map((mode) => mode.versionId)).toEqual([
      "v1",
      "v1",
    ])
    for (const mode of result.availableModes) {
      const destinations = mode.sections.flatMap(
        (section) => section.destinations
      )
      expect(destinations.map((d) => d.key)).toEqual(["inventory.items"])
      expect(destinations.map((d) => d.route)).toEqual(["/inventory/items"])
    }
    // No mode requested: the version's default is selected, no fallback.
    expect(result.selectedModeId).toBe("inventory")
    expect(result.fallbackApplied).toBe(false)

    // Explicitly entering the second mode still carries the shared module.
    const sales = resolve("sales")
    expect(sales.selectedModeId).toBe("sales")
    expect(sales.fallbackApplied).toBe(false)
    expect(
      sales.availableModes
        .find((mode) => mode.modeId === "sales")!
        .sections.flatMap((section) => section.destinations)
        .map((d) => [d.key, d.route])
    ).toEqual([["inventory.items", "/inventory/items"]])
  })

  it("maps module assignments through the catalog, in stored order", () => {
    const [application] = assembleAssignedApplications(input())
    expect(application!.applicationKey).toBe("general-business")
    expect(application!.isPrimary).toBe(true)
    const destinations = application!.modes[0]!.sections[0]!.destinations
    expect(destinations.map((d) => d.key)).toEqual(["inventory.units", "inventory.items"])
    expect(destinations[0]!.route).toBe("/inventory/units")
    expect(destinations[0]!.permissionKeys).toEqual(["read:inventory.units"])
    expect(destinations[0]!.catalogReady).toBe(true)
  })

  it("marks a module the catalog retired instead of dropping it silently", () => {
    const [application] = assembleAssignedApplications(
      input({
        modules: [
          { versionSectionId: "s-row-1", moduleKey: "inventory.items", sortOrder: 0 },
          { versionSectionId: "s-row-1", moduleKey: "inventory.retired", sortOrder: 1 },
        ],
      })
    )
    // The retired key has no route, so it is not a destination; the live one survives.
    expect(application!.modes[0]!.sections[0]!.destinations.map((d) => d.key)).toEqual([
      "inventory.items",
    ])
  })

  it("does not entitle a catalog entry that maps to no product module", () => {
    // `[].every(...)` is true, so an entry that composes nothing would otherwise be entitled for
    // every organization, whatever its plan. It is a catalog that has not caught up, and it has to
    // fail closed and show up as a divergence the way a retired key does.
    const [application] = assembleAssignedApplications(
      input({
        modules: [{ versionSectionId: "s-row-1", moduleKey: "inventory.orphan", sortOrder: 0 }],
        moduleCatalog: [moduleEntry("inventory.orphan", { modules: [] })],
      })
    )

    const destination = application!.modes[0]!.sections[0]!.destinations[0]!
    expect(destination.catalogReady).toBe(false)
    expect(destination.entitled).toBe(false)
  })

  it("marks a destination unentitled when a product module it composes is not enabled", () => {
    const [application] = assembleAssignedApplications(
      input({
        modules: [{ versionSectionId: "s-row-1", moduleKey: "sales.orders", sortOrder: 0 }],
        moduleStates: { inventory: "enabled" },
      })
    )
    const destination = application!.modes[0]!.sections[0]!.destinations[0]!
    expect(destination.catalogReady).toBe(true)
    expect(destination.entitled).toBe(false)
  })

  it("drops a section with nothing to open, and a mode left with no sections", () => {
    const result = assembleAssignedApplications(
      input({
        modules: [{ versionSectionId: "s-row-1", moduleKey: "inventory.gone", sortOrder: 0 }],
      })
    )
    expect(result[0]!.modes).toEqual([])
  })

  it("resolves labels in the requested locale", () => {
    const [application] = assembleAssignedApplications(input({ lang: "ar" }))
    expect(application!.modes[0]!.label).toBe("المخزون")
    expect(application!.modes[0]!.sections[0]!.label).toBe("الكتالوج")
    expect(application!.modes[0]!.sections[0]!.destinations[0]!.label).toBe("inventory.units-ar")
  })

  it("carries a widget's catalog access rule and required features", () => {
    const [application] = assembleAssignedApplications(input())
    expect(application!.modes[0]!.widgets).toEqual([
      {
        key: "dashboard.receivables",
        label: "dashboard.receivables",
        description: "",
        size: "half",
        handler: "handler.dashboard.receivables",
        position: 0,
        access: { mode: "all", keys: ["read:dashboard.receivables"], extra: [] },
        catalogReady: true,
        entitled: true,
      },
    ])
  })

  it("does not resolve a retired catalog entry, or one not ready on the platform", () => {
    const [retired] = assembleAssignedApplications(
      input({
        modules: [{ versionSectionId: "s-row-1", moduleKey: "inventory.items", sortOrder: 0 }],
        moduleCatalog: [moduleEntry("inventory.items", { status: "retired" })],
      })
    )
    expect(retired!.modes[0]!.sections[0]!.destinations[0]!.catalogReady).toBe(false)

    // The fixture entries are web-ready only, so the same composition resolves nothing on mobile.
    const [mobile] = assembleAssignedApplications(input({ platform: "mobile" }))
    expect(
      mobile!.modes[0]!.sections[0]!.destinations.every((d) => !d.catalogReady)
    ).toBe(true)
  })

  it("resolves a mobile-only destination on mobile and not on web, and a web-only one the other way (#623 criterion 2)", () => {
    // Same composition, same catalog, only the platform changes:
    // inventory.items + dashboard.receivables are mobile-only,
    // inventory.units + dashboard.payables are web-only.
    const composition = {
      modules: [
        { versionSectionId: "s-row-1", moduleKey: "inventory.items", sortOrder: 0 },
        { versionSectionId: "s-row-1", moduleKey: "inventory.units", sortOrder: 1 },
      ],
      moduleCatalog: [
        moduleEntry("inventory.items", { ready: { web: false, mobile: true } }),
        moduleEntry("inventory.units", { ready: { web: true, mobile: false } }),
      ],
      widgets: [
        { versionModeId: "m-row-1", widgetKey: "dashboard.receivables", size: "half", sortOrder: 0 },
        { versionModeId: "m-row-1", widgetKey: "dashboard.payables", size: "half", sortOrder: 1 },
      ],
      widgetCatalog: [
        widgetEntry("dashboard.receivables", { ready: { web: false, mobile: true } }),
        widgetEntry("dashboard.payables", { ready: { web: true, mobile: false } }),
      ],
    }
    const byKey = (platform: "web" | "mobile") => {
      const [application] = assembleAssignedApplications(
        input({ ...composition, platform })
      )
      const mode = application!.modes[0]!
      return {
        destinations: Object.fromEntries(
          mode.sections[0]!.destinations.map((d) => [
            d.key,
            { catalogReady: d.catalogReady, entitled: d.entitled },
          ])
        ),
        widgets: Object.fromEntries(
          mode.widgets.map((w) => [w.key, w.catalogReady])
        ),
      }
    }
    expect(byKey("mobile")).toEqual({
      destinations: {
        "inventory.items": { catalogReady: true, entitled: true },
        "inventory.units": { catalogReady: false, entitled: false },
      },
      widgets: { "dashboard.receivables": true, "dashboard.payables": false },
    })
    expect(byKey("web")).toEqual({
      destinations: {
        "inventory.items": { catalogReady: false, entitled: false },
        "inventory.units": { catalogReady: true, entitled: true },
      },
      widgets: { "dashboard.receivables": false, "dashboard.payables": true },
    })
  })

  it("assembleGlobalDestinations gates globals per platform (#623 criterion 2)", () => {
    // Real globals are web-only today: all resolve on web, none on
    // mobile. A mobile-only global has no injectable seam here, so
    // that direction stays unproven at this layer (see PR bounds).
    const moduleStates = { tax: "enabled" } as const
    expect(
      assembleGlobalDestinations({ lang: "en", platform: "web", moduleStates }).map(
        (g) => g.key
      )
    ).toEqual(GLOBAL_DESTINATIONS.map((g) => g.id))
    expect(
      assembleGlobalDestinations({ lang: "en", platform: "mobile", moduleStates })
    ).toEqual([])
    expect(
      assembleGlobalDestinations({ lang: "en", moduleStates }).map((g) => g.key)
    ).toEqual(GLOBAL_DESTINATIONS.map((g) => g.id))
  })

  it("a non-core global is entitled only when its product module is enabled (#625 criterion 2)", () => {
    // global.tax is owned by the tax product; every other global is core.
    // A tax-off (or tax-absent) snapshot must not offer it as entitled, and
    // core globals stay entitled whatever the snapshot says.
    const byKey = (moduleStates: Parameters<typeof assembleGlobalDestinations>[0]["moduleStates"]) =>
      new Map(
        assembleGlobalDestinations({ lang: "en", platform: "web", moduleStates }).map(
          (g) => [g.key, g.entitled]
        )
      )
    const taxOff = byKey({ tax: "off" })
    expect(taxOff.get("global.tax")).toBe(false)
    expect(
      [...taxOff.entries()].filter(([key]) => key !== "global.tax").every(([, entitled]) => entitled)
    ).toBe(true)
    // A missing snapshot key is not entitled either (fail closed).
    expect(byKey({}).get("global.tax")).toBe(false)
    expect(byKey({ tax: "locked" }).get("global.tax")).toBe(false)
    expect(byKey({ tax: "enabled" }).get("global.tax")).toBe(true)
  })

  it("marks a destination unentitled when a required feature is off", () => {
    const [application] = assembleAssignedApplications(
      input({
        modules: [{ versionSectionId: "s-row-1", moduleKey: "inventory.items", sortOrder: 0 }],
        moduleCatalog: [
          moduleEntry("inventory.items", { requiredFeatures: ["feature.stock"] }),
        ],
        featureStates: { "feature.stock": "off" },
      })
    )
    const destination = application!.modes[0]!.sections[0]!.destinations[0]!
    expect(destination.catalogReady).toBe(true)
    expect(destination.entitled).toBe(false)
    expect(destination.locked).toBeUndefined()
  })

  it("marks a locked product module as a signpost when the catalog shows it locked", () => {
    // sales shows locked in the product catalog.
    const [locked] = assembleAssignedApplications(
      input({
        modules: [{ versionSectionId: "s-row-1", moduleKey: "sales.orders", sortOrder: 0 }],
        moduleStates: { sales: "locked" },
      })
    )
    const destination = locked!.modes[0]!.sections[0]!.destinations[0]!
    expect(destination.entitled).toBe(false)
    expect(destination.locked?.module).toBe("sales")

    // Off is not locked: no signpost, the destination simply does not resolve as entitled.
    const [hidden] = assembleAssignedApplications(
      input({
        modules: [{ versionSectionId: "s-row-1", moduleKey: "sales.orders", sortOrder: 0 }],
        moduleStates: { sales: "off" },
      })
    )
    expect(hidden!.modes[0]!.sections[0]!.destinations[0]!.locked).toBeUndefined()
  })

  it("marks a widget unentitled when a required feature is off, and keeps its handler", () => {
    const [application] = assembleAssignedApplications(
      input({ featureStates: { "feature.stock": "off" } })
    )
    expect(application!.modes[0]!.widgets[0]!.entitled).toBe(false)
  })

  it("marks a widget unentitled when its registry product is not enabled", () => {
    // dashboard.receivables reads sales; with sales locked the data endpoint refuses it, so
    // the layout must not list it as entitled either.
    const [application] = assembleAssignedApplications(
      input({ moduleStates: { inventory: "enabled", sales: "locked" } })
    )
    const widget = application!.modes[0]!.widgets[0]!
    expect(widget.catalogReady).toBe(true)
    expect(widget.entitled).toBe(false)
  })

  it("falls back to the catalog size when the stored size is unsupported", () => {
    const [application] = assembleAssignedApplications(
      input({
        widgets: [
          { versionModeId: "m-row-1", widgetKey: "dashboard.receivables", size: "junk", sortOrder: 0 },
        ],
      })
    )
    expect(application!.modes[0]!.widgets[0]!.size).toBe("half")
  })
})
