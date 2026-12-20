import { describe, expect, it } from "vitest"
import type { AppModeDef, GlobalDestinationDef } from "../modes/index.js"
import type { PermissionKey } from "../role/permission-catalog.js"
import {
  resolveNavigation,
  type NavigationResolverInput,
} from "./resolver.js"

/**
 * Pure resolver tests (TEST-PLAN section 5). The registry passed in is fake but uses real
 * MODULES keys, because suite ownership is derived from MODULES: item/item_category ->
 * inventory, tax_code -> tax, accounting -> accounting, organization -> core.
 */

const L = (en: string) => ({ en, ar: `ar:${en}` })

const dest = (
  over: Partial<AppModeDef["destinations"][number]> & { id: string }
): AppModeDef["destinations"][number] => ({
  section: "main",
  module: "item",
  route: "/items",
  label: L(over.id),
  icon: "package",
  permissionKeys: ["read:item"],
  ready: { web: true, mobile: false },
  ...over,
})

const mode = (over: Partial<AppModeDef> & { id: AppModeDef["id"] }): AppModeDef => ({
  label: L(over.id),
  description: L(`${over.id} desc`),
  icon: "package",
  order: 10,
  status: "ga",
  layout: "standard",
  ready: { web: true, mobile: false },
  home: over.destinations?.[0]?.id ?? `${over.id}.x`,
  sections: [{ id: "main", label: L("Main") }],
  destinations: [],
  mobilePrimaryDestinationIds: [],
  viewerDefaultAccess: true,
  ...over,
})

const MODES: AppModeDef[] = [
  mode({
    id: "inventory",
    order: 10,
    home: "inventory.items",
    destinations: [
      dest({ id: "inventory.items", primaryForModule: true }),
      dest({
        id: "inventory.categories",
        module: "item_category",
        route: "/item-categories",
        permissionKeys: ["read:item-category"],
      }),
      dest({
        id: "inventory.batches",
        module: "item",
        route: "/batches",
        permissionKeys: ["read:item"],
        requiredFeatures: ["feature.batch_tracking"],
      }),
    ],
    mobilePrimaryDestinationIds: ["inventory.items", "inventory.categories"],
  }),
  mode({
    id: "accounting",
    order: 40,
    destinations: [
      dest({
        id: "accounting.accounts",
        module: "accounting",
        route: "/accounting",
        permissionKeys: ["read:accounting"],
      }),
    ],
  }),
  mode({
    id: "crm",
    order: 60,
    status: "planned",
    ready: { web: false, mobile: false },
    destinations: [
      dest({
        id: "crm.leads",
        module: "item",
        route: "/crm/leads",
        ready: { web: false, mobile: false },
      }),
    ],
  }),
]

const GLOBALS: GlobalDestinationDef[] = [
  {
    id: "global.settings",
    module: "organization",
    route: "/details",
    label: L("Settings"),
    icon: "settings",
    permissionKeys: ["read:organization"],
    ready: { web: true, mobile: true },
  },
  {
    id: "global.tax",
    module: "tax_code",
    route: "/tax",
    label: L("Tax"),
    icon: "percent",
    permissionKeys: ["list:tax-code"],
    ready: { web: true, mobile: false },
  },
]

const ALL_ON: NavigationResolverInput["moduleStates"] = {
  inventory: "enabled",
  accounting: "enabled",
  tax: "enabled",
  core: "enabled",
}

const allow =
  (...keys: string[]) =>
  (key: PermissionKey, resourceId?: string) =>
    keys.includes(resourceId ? `${key}#${resourceId}` : key)

const base: NavigationResolverInput = {
  platform: "web",
  lang: "en",
  moduleStates: ALL_ON,
  hasPermission: allow(
    "access:mode#inventory",
    "access:mode#accounting",
    "read:item",
    "read:item-category",
    "read:accounting",
    "read:organization",
    "list:tax-code"
  ),
}

const run = (
  over: Partial<NavigationResolverInput> = {},
  modes = MODES,
  globals = GLOBALS
) => resolveNavigation({ ...base, ...over }, modes, globals)

describe("resolveNavigation", () => {
  it("includes destinations when suite enabled, mode allowed and destination permission held", () => {
    const r = run()
    const inv = r.modes.find((m) => m.id === "inventory")
    expect(inv?.sections[0]?.destinations.map((d) => d.id)).toEqual([
      "inventory.items",
      "inventory.categories",
    ])
    expect(inv?.home).toBe("inventory.items")
    expect(r.modes.map((m) => m.id)).toEqual(["inventory", "accounting"])
    expect(r.globals.map((g) => g.id)).toEqual(["global.settings", "global.tax"])
  })

  it("is deterministic for identical input", () => {
    expect(run()).toEqual(run())
  })

  it("excludes destinations whose suite is off or locked, without hiding unrelated ones", () => {
    const r = run({
      moduleStates: { ...ALL_ON, accounting: "off" },
    })
    expect(r.modes.map((m) => m.id)).toEqual(["inventory"])
    // A locked suite the catalog asks to show locked stays as a signpost, marked, not hidden.
    const r2 = run({ moduleStates: { ...ALL_ON, tax: "locked" } })
    expect(r2.globals.map((g) => g.id)).toEqual([
      "global.settings",
      "global.tax",
    ])
    // The upgrade prompt names the cheapest *public* plan that includes the module. Free is retired
    // in place (#1096), so it no longer points a user at a plan nobody can buy; Pro is the first one.
    expect(r2.globals.find((g) => g.id === "global.tax")?.locked).toEqual({
      module: "tax",
      plan: "Pro",
    })
    expect(r2.modes.map((m) => m.id)).toEqual(["inventory", "accounting"])
  })

  it("excludes the mode when access:mode is missing or denied", () => {
    const r = run({
      hasPermission: allow(
        "access:mode#accounting",
        "read:item",
        "read:item-category",
        "read:accounting",
        "read:organization"
      ),
    })
    expect(r.modes.map((m) => m.id)).toEqual(["accounting"])
  })

  it("excludes only the destination whose permission is missing", () => {
    const r = run({
      hasPermission: allow(
        "access:mode#inventory",
        "read:item",
        "read:organization",
        "list:tax-code"
      ),
    })
    const inv = r.modes.find((m) => m.id === "inventory")
    expect(inv?.sections[0]?.destinations.map((d) => d.id)).toEqual([
      "inventory.items",
    ])
  })

  it("shows no mode when mode access exists without any destination permission", () => {
    const r = run({ hasPermission: allow("access:mode#inventory", "read:organization") })
    expect(r.modes).toEqual([])
    expect(r.globals.map((g) => g.id)).toEqual(["global.settings"])
  })

  it("shows no mode when destination permissions exist without mode access", () => {
    const r = run({
      hasPermission: allow("read:item", "read:item-category", "read:organization"),
    })
    expect(r.modes).toEqual([])
  })

  it("excludes only the destination whose required feature is not enabled", () => {
    const r = run()
    expect(
      r.modes[0]?.sections[0]?.destinations.map((d) => d.id)
    ).not.toContain("inventory.batches")
    const r2 = run({ featureStates: { "feature.batch_tracking": "enabled" } })
    expect(r2.modes[0]?.sections[0]?.destinations.map((d) => d.id)).toContain(
      "inventory.batches"
    )
    const r3 = run({ featureStates: { "feature.batch_tracking": "frozen" } })
    expect(
      r3.modes[0]?.sections[0]?.destinations.map((d) => d.id)
    ).not.toContain("inventory.batches")
  })

  it("excludes destinations and modes not ready on the platform", () => {
    const r = run({ platform: "mobile" })
    expect(r.modes).toEqual([])
    expect(r.globals.map((g) => g.id)).toEqual(["global.settings"])
  })

  it("resolves a mobile-only mode on mobile and hides it on web, and vice versa (#623 criterion 2)", () => {
    const modes: AppModeDef[] = [
      mode({
        id: "inventory",
        ready: { web: false, mobile: true },
        home: "inventory.items",
        destinations: [
          dest({
            id: "inventory.items",
            ready: { web: false, mobile: true },
          }),
        ],
        mobilePrimaryDestinationIds: ["inventory.items"],
      }),
      mode({
        id: "accounting",
        order: 40,
        ready: { web: true, mobile: false },
        home: "accounting.accounts",
        destinations: [
          dest({
            id: "accounting.accounts",
            module: "accounting",
            route: "/accounting",
            permissionKeys: ["read:accounting"],
            ready: { web: true, mobile: false },
          }),
        ],
      }),
    ]
    const mobile = run({ platform: "mobile" }, modes, [])
    expect(mobile.modes.map((m) => m.id)).toEqual(["inventory"])
    expect(
      mobile.modes[0]?.sections[0]?.destinations.map((d) => d.id)
    ).toEqual(["inventory.items"])
    expect(mobile.modes[0]?.home).toBe("inventory.items")

    const web = run({ platform: "web" }, modes, [])
    expect(web.modes.map((m) => m.id)).toEqual(["accounting"])
    expect(web.modes[0]?.sections[0]?.destinations.map((d) => d.id)).toEqual([
      "accounting.accounts",
    ])
  })

  it("never resolves planned modes or unreleased destinations", () => {
    const r = run({
      hasPermission: allow(
        "access:mode#crm",
        "read:item",
        "read:organization"
      ),
    })
    expect(r.modes.find((m) => m.id === "crm")).toBeUndefined()
  })

  it("keeps Core globals available even when the snapshot has no core entry", () => {
    const r = run({ moduleStates: { inventory: "enabled" } })
    expect(r.globals.map((g) => g.id)).toEqual(["global.settings"])
  })

  it("falls back to the first surviving destination when the home is gated out", () => {
    const r = run({
      hasPermission: allow(
        "access:mode#inventory",
        "read:item-category",
        "read:organization"
      ),
    })
    expect(r.modes[0]?.home).toBe("inventory.categories")
  })

  it("splits mobile primaries and More from surviving destinations", () => {
    const r = run()
    const inv = r.modes.find((m) => m.id === "inventory")
    expect(inv?.mobilePrimaryDestinationIds).toEqual([
      "inventory.items",
      "inventory.categories",
    ])
    expect(inv?.mobileMoreDestinationIds).toEqual([])
    const r2 = run({
      hasPermission: allow(
        "access:mode#inventory",
        "read:item",
        "read:organization"
      ),
    })
    expect(r2.modes[0]?.mobilePrimaryDestinationIds).toEqual(["inventory.items"])
    expect(r2.modes[0]?.mobileMoreDestinationIds).toEqual([])
  })

  it("resolves labels to the request locale", () => {
    const r = run({ lang: "ar" })
    expect(r.modes[0]?.label).toBe("ar:inventory")
    expect(r.modes[0]?.sections[0]?.destinations[0]?.label).toBe(
      "ar:inventory.items"
    )
  })

  it("derives the product from MODULES, never from the registry entry", () => {
    const r = run()
    const tax = r.globals.find((g) => g.id === "global.tax")
    expect(tax?.product).toBe("tax")
    const acc = r.modes.find((m) => m.id === "accounting")
    expect(acc?.sections[0]?.destinations[0]?.product).toBe("accounting")
  })
})
