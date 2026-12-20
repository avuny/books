import { describe, expect, it } from "vitest"
import {
  APP_MODULE_CATALOG,
  APP_WIDGET_CATALOG,
  appCatalogVersion,
  appModuleProducts,
  appWidgetProducts,
  deriveAppModuleCatalog,
  validateAppModuleCatalog,
  validateAppWidgetCatalog,
} from "./catalog.js"
import type {
  AppModuleCatalogEntry,
  AppWidgetCatalogEntry,
} from "./types.js"
import { APP_MODES, GLOBAL_DESTINATIONS } from "../modes/registry.js"
import {
  DASHBOARD_WIDGET_IDS,
  DASHBOARD_WIDGET_SIZES,
} from "../dashboard/constants.js"
import { DASHBOARD_WIDGETS } from "../dashboard/widgets.js"
import {
  dashboardTranslationsAr,
  dashboardTranslationsEn,
} from "../dashboard/locales/index.js"

const validModule = (): AppModuleCatalogEntry => ({
  key: "general.items",
  label: { en: "Items", ar: "الأصناف" },
  description: { en: "Manage items", ar: "إدارة الأصناف" },
  icon: "package",
  route: "/items",
  modules: ["item"],
  permissionKeys: ["read:item"],
  ready: { web: true, mobile: false },
  status: "released",
})

const validWidget = (): AppWidgetCatalogEntry => ({
  key: "general.revenue-trend",
  label: { en: "Revenue trend", ar: "اتجاه الإيرادات" },
  description: { en: "Revenue over time", ar: "الإيرادات عبر الزمن" },
  handler: "dashboard.revenue-trend",
  access: { mode: "all", keys: ["read:sales-invoice"] },
  ready: { web: true, mobile: true },
  sizes: ["wide", "half"],
  status: "released",
})

describe("shipped catalogs", () => {
  it("the populated catalogs validate clean", () => {
    expect(validateAppModuleCatalog()).toEqual([])
    expect(validateAppWidgetCatalog()).toEqual([])
    expect(APP_MODULE_CATALOG.length).toBeGreaterThan(0)
    expect(APP_WIDGET_CATALOG).toHaveLength(DASHBOARD_WIDGET_IDS.length)
  })

  it("covers the BA-D7 seed list exactly, derived not copied", () => {
    // ga modes' destinations ready on either platform (#623 criterion 2:
    // mobile readiness is independent from web), plus the globals ready
    // on either platform.
    const shipped = [
      ...APP_MODES.filter((m) => m.status === "ga").flatMap((mode) =>
        mode.destinations
          .filter((d) => d.ready.web || d.ready.mobile)
          .map((d) => ({ layout: mode.layout, d }))
      ),
      ...GLOBAL_DESTINATIONS.filter((d) => d.ready.web || d.ready.mobile).map(
        (d) => ({ layout: "standard" as const, d })
      ),
    ]
    expect(APP_MODULE_CATALOG).toHaveLength(shipped.length)
    for (const { layout, d } of shipped) {
      const entry = APP_MODULE_CATALOG.find((e) => e.route === d.route)
      expect(entry, `destination ${d.id}`).toBeDefined()
      expect(entry!.label).toEqual(d.label)
      expect(entry!.icon).toBe(d.icon)
      expect(entry!.modules).toEqual([d.module])
      expect(entry!.permissionKeys).toEqual(d.permissionKeys)
      expect(entry!.requiredFeatures).toEqual(d.requiredFeatures)
      expect(entry!.ready).toEqual({ web: d.ready.web, mobile: d.ready.mobile })
      expect(entry!.status).toBe("released")
      expect(entry!.layouts).toEqual(layout === "pos" ? ["pos"] : undefined)
    }
  })

  it("ships the people.self-service (My HR) entry for #471", () => {
    const entry = APP_MODULE_CATALOG.find((e) => e.key === "general.self-service")
    expect(entry).toBeDefined()
    expect(entry!.label).toEqual({ en: "My HR", ar: "موارد بشرية الخاصة بي" })
    expect(entry!.route).toBe("/hr/me")
    expect(entry!.modules).toEqual(["hr_self"])
    expect(entry!.permissionKeys).toEqual(["read:hr-self"])
    expect(entry!.ready).toEqual({ web: true, mobile: false })
    expect(entry!.status).toBe("released")
    expect(entry!.description.en.length).toBeGreaterThan(0)
    expect(entry!.description.ar.length).toBeGreaterThan(0)
  })

  it("keeps beta and planned destinations out until they ship (SPEC 4.1, BA-D7)", () => {
    const excluded = [
      // beta modes (POS) are not part of the initial General Business seed list
      ...APP_MODES.filter((m) => m.status !== "ga").flatMap((mode) => mode.destinations),
      // destinations inside ga modes ready on neither platform
      ...APP_MODES.filter((m) => m.status === "ga").flatMap((mode) =>
        mode.destinations.filter((d) => !d.ready.web && !d.ready.mobile)
      ),
    ]
    expect(excluded.length).toBeGreaterThan(0)
    for (const d of excluded) {
      expect(
        APP_MODULE_CATALOG.some((e) => e.route === d.route),
        `destination ${d.id} must not be selectable yet`
      ).toBe(false)
    }
    // #624 criterion 1, negative leg, named: while POS is beta, neither
    // POS destination is a catalog entry a Business Application can
    // publish, and no shipped entry carries the pos layout.
    for (const id of ["pos.terminal", "pos.sale-history"]) {
      const dest = APP_MODES.find((m) => m.id === "pos")!.destinations.find(
        (d) => d.id === id
      )!
      expect(
        APP_MODULE_CATALOG.some((e) => e.route === dest.route),
        `${id} must not be in the shipped catalog while POS is beta`
      ).toBe(false)
    }
    expect(
      APP_MODULE_CATALOG.some((e) => e.layouts?.includes("pos")),
      "no shipped catalog entry may carry layouts:[pos] while POS is beta"
    ).toBe(false)
  })

  it("admits POS destinations only on graduation to ga (#624 slice 0)", () => {
    // Synthetic fixture: the shipped registry keeps POS beta, so the
    // graduation path is proven on a ga copy. Admission needs both the
    // ga flip (the default derivation only sources ga modes) and a
    // catalog-details row per destination, which POS does not have yet.
    const pos = APP_MODES.find((m) => m.id === "pos")!
    const details = Object.fromEntries(
      pos.destinations.map((d) => [
        d.id,
        {
          key: `general.${d.id.replace(".", "-")}`,
          description: { en: d.id, ar: d.id },
        },
      ])
    )
    const sourcesFor = (status: typeof pos.status) =>
      [{ ...pos, status }]
        .filter((m) => m.status === "ga")
        .flatMap((mode) =>
          mode.destinations.map((dest) => ({ layout: mode.layout, dest }))
        )

    // A details row alone cannot admit a beta destination either: the
    // beta sources are empty, so the details name unknown destinations.
    expect(() => deriveAppModuleCatalog(sourcesFor("beta"), details)).toThrow(
      /details name unknown destination pos\.terminal/
    )

    const { entries, keyByDestination } = deriveAppModuleCatalog(
      sourcesFor("ga"),
      details
    )
    expect(entries.map((e) => e.route).sort()).toEqual(
      pos.destinations.map((d) => d.route).sort()
    )
    for (const entry of entries) {
      expect(entry.layouts).toEqual(["pos"])
      expect(entry.ready).toEqual({ web: true, mobile: false })
      expect(entry.status).toBe("released")
    }
    expect(Object.keys(keyByDestination).sort()).toEqual([
      "pos.sale-history",
      "pos.terminal",
    ])
  })

  it("stays general.* until a real industry domain ships (AUDIT-P0 section 4)", () => {
    for (const entry of APP_MODULE_CATALOG) {
      expect(entry.key.startsWith("general.")).toBe(true)
    }
  })

  it("covers every dashboard widget, derived not copied", () => {
    for (const widget of DASHBOARD_WIDGETS) {
      const kebab = widget.id.replace(/_/g, "-")
      const entry = APP_WIDGET_CATALOG.find((e) => e.key === `dashboard.${kebab}`)
      expect(entry, `widget ${widget.id}`).toBeDefined()
      expect(entry!.handler).toBe(`dashboard.${kebab}`)
      expect(entry!.access).toEqual(widget.access)
      expect(entry!.sizes).toEqual([widget.size])
      expect(entry!.sizes.every((s) => DASHBOARD_WIDGET_SIZES.includes(s))).toBe(true)
      expect(entry!.status).toBe("released")
      expect(entry!.ready).toEqual({ web: true, mobile: false })
      // Labels are the locale entries both clients render.
      expect(entry!.label.en).toBe(dashboardTranslationsEn.widgets[widget.id])
      expect(entry!.label.ar).toBe(dashboardTranslationsAr.widgets[widget.id])
    }
  })

  it("has a stable version hash for the same catalog", () => {
    expect(appCatalogVersion()).toBe(appCatalogVersion())
  })
})

describe("deriveAppModuleCatalog readiness independence (#623 criterion 2)", () => {
  // Synthetic destinations cloned from a real one: no real destination is
  // mobile-ready yet, so both directions are proven with fixtures and the
  // shipped catalog above stays byte-identical (same entries, same
  // appCatalogVersion) until a real flip.
  const baseDest = APP_MODES.find((m) => m.id === "inventory")!.destinations[0]!
  const source = (id: string, ready: { web: boolean; mobile: boolean }) => ({
    layout: "standard" as const,
    dest: { ...baseDest, id, route: `/${id.replace(".", "/")}`, ready },
  })
  const details = (id: string) => ({
    [id]: { key: `general.${id.split(".")[1]}`, description: { en: id, ar: id } },
  })

  it("admits a mobile-ready/web-not destination, readiness verbatim", () => {
    const { entries, keyByDestination } = deriveAppModuleCatalog(
      [source("inventory.mobile-only", { web: false, mobile: true })],
      details("inventory.mobile-only")
    )
    expect(entries).toHaveLength(1)
    expect(entries[0]!.ready).toEqual({ web: false, mobile: true })
    expect(keyByDestination).toEqual({
      "inventory.mobile-only": "general.mobile-only",
    })
  })

  it("admits a web-ready/mobile-not destination, readiness verbatim", () => {
    const { entries } = deriveAppModuleCatalog(
      [source("inventory.web-only", { web: true, mobile: false })],
      details("inventory.web-only")
    )
    expect(entries).toHaveLength(1)
    expect(entries[0]!.ready).toEqual({ web: true, mobile: false })
  })

  it("excludes a destination ready on neither platform", () => {
    const { entries } = deriveAppModuleCatalog(
      [source("inventory.planned", { web: false, mobile: false })],
      {}
    )
    expect(entries).toEqual([])
    // Details for an unshipped destination are still an error, and a
    // mobile-only destination still needs its details row.
    expect(() =>
      deriveAppModuleCatalog(
        [source("inventory.planned", { web: false, mobile: false })],
        details("inventory.planned")
      )
    ).toThrow(/details for unshipped destination/)
    expect(() =>
      deriveAppModuleCatalog(
        [source("inventory.mobile-only", { web: false, mobile: true })],
        {}
      )
    ).toThrow(/has no catalog details/)
  })

  it("ships no mobile-ready entry today, so the fix is inert on real data", () => {
    expect(APP_MODULE_CATALOG.every((e) => !e.ready.mobile)).toBe(true)
  })
})

describe("appModuleProducts derives ownership", () => {
  it("derives a single product", () => {
    expect(appModuleProducts(validModule())).toEqual(["inventory"])
  })

  it("derives a sorted union for a combined workflow", () => {
    expect(
      appModuleProducts({ modules: ["customer", "item"] })
    ).toEqual(["inventory", "sales"])
  })
})

describe("appWidgetProducts derives ownership from access keys", () => {
  it("derives from required and extra keys", () => {
    expect(
      appWidgetProducts({
        access: { mode: "any", keys: ["read:sales-invoice"], extra: ["read:item"] },
      })
    ).toEqual(["inventory", "sales"])
  })
})

describe("validateAppModuleCatalog catches mistakes", () => {
  it("accepts a valid entry", () => {
    expect(validateAppModuleCatalog([validModule()])).toEqual([])
  })

  it("accepts a declared product set that matches the derived set", () => {
    const entry: AppModuleCatalogEntry = {
      ...validModule(),
      modules: ["customer", "item"],
      permissionKeys: ["read:customer", "read:item"],
      products: ["sales", "inventory"],
    }
    expect(validateAppModuleCatalog([entry])).toEqual([])
  })

  it("rejects duplicate keys", () => {
    const problems = validateAppModuleCatalog([validModule(), validModule()])
    expect(problems.some((p) => p.problem.includes("duplicate key"))).toBe(true)
  })

  it("rejects a key without a namespace", () => {
    const problems = validateAppModuleCatalog([
      { ...validModule(), key: "items" },
    ])
    expect(problems.some((p) => p.problem.includes("namespaced"))).toBe(true)
  })

  it("rejects an unknown module", () => {
    const entry = {
      ...validModule(),
      modules: ["gym_member"],
      permissionKeys: [],
    } as unknown as AppModuleCatalogEntry
    const problems = validateAppModuleCatalog([entry])
    expect(problems.some((p) => p.problem.includes("unknown module gym_member"))).toBe(true)
  })

  it("rejects a permission from an unlisted resource", () => {
    const problems = validateAppModuleCatalog([
      { ...validModule(), permissionKeys: ["read:customer"] },
    ])
    expect(
      problems.some((p) => p.problem.includes("does not belong to a listed module"))
    ).toBe(true)
  })

  it("rejects a permission that is not grantable", () => {
    const entry = {
      ...validModule(),
      modules: ["organization_user"],
      permissionKeys: ["join:organization-user"],
    } as unknown as AppModuleCatalogEntry
    const problems = validateAppModuleCatalog([entry])
    expect(problems.some((p) => p.problem.includes("is not grantable"))).toBe(true)
  })

  it("rejects a declared product set that drifts from the derived set", () => {
    const problems = validateAppModuleCatalog([
      { ...validModule(), products: ["sales"] },
    ])
    expect(problems.some((p) => p.problem.includes("do not match the derived set"))).toBe(true)
  })

  it("rejects a bad route, icon and missing Arabic", () => {
    const problems = validateAppModuleCatalog([
      {
        ...validModule(),
        route: "items",
        icon: "Package Icon",
        label: { en: "Items", ar: " " },
      },
    ])
    expect(problems.some((p) => p.problem.includes("route must start with /"))).toBe(true)
    expect(problems.some((p) => p.problem.includes("bad icon"))).toBe(true)
    expect(problems.some((p) => p.problem.includes("label needs en and ar"))).toBe(true)
  })

  it("rejects unknown or missing platform readiness", () => {
    const entry = {
      ...validModule(),
      ready: { web: true, tablet: true },
    } as unknown as AppModuleCatalogEntry
    const problems = validateAppModuleCatalog([entry])
    expect(problems.some((p) => p.problem.includes("unknown platform tablet"))).toBe(true)
    expect(problems.some((p) => p.problem.includes("readiness for mobile is missing"))).toBe(true)
  })

  it("rejects an unknown status", () => {
    const entry = { ...validModule(), status: "beta" } as unknown as AppModuleCatalogEntry
    const problems = validateAppModuleCatalog([entry])
    expect(problems.some((p) => p.problem.includes("unknown status beta"))).toBe(true)
  })
})

describe("validateAppWidgetCatalog catches mistakes", () => {
  it("accepts a valid entry", () => {
    expect(validateAppWidgetCatalog([validWidget()])).toEqual([])
  })

  it("rejects duplicate keys", () => {
    const problems = validateAppWidgetCatalog([validWidget(), validWidget()])
    expect(problems.some((p) => p.problem.includes("duplicate key"))).toBe(true)
  })

  it("rejects a key without a namespace", () => {
    const problems = validateAppWidgetCatalog([
      { ...validWidget(), key: "revenue" },
    ])
    expect(problems.some((p) => p.problem.includes("namespaced"))).toBe(true)
  })

  it("rejects a bad handler and an unknown permission", () => {
    const entry = {
      ...validWidget(),
      handler: "Revenue Handler",
      access: { mode: "all", keys: ["read:crystal-ball"] },
    } as unknown as AppWidgetCatalogEntry
    const problems = validateAppWidgetCatalog([entry])
    expect(problems.some((p) => p.problem.includes("bad handler"))).toBe(true)
    expect(problems.some((p) => p.problem.includes("unknown resource"))).toBe(true)
  })

  it("rejects empty access keys and empty sizes", () => {
    const problems = validateAppWidgetCatalog([
      { ...validWidget(), access: { mode: "all", keys: [] }, sizes: [] },
    ])
    expect(problems.some((p) => p.problem.includes("needs a permission key"))).toBe(true)
    expect(problems.some((p) => p.problem.includes("needs at least one size"))).toBe(true)
  })
})

describe("appCatalogVersion", () => {
  it("is deterministic and changes with content", () => {
    const a = appCatalogVersion([validModule()], [validWidget()])
    expect(appCatalogVersion([validModule()], [validWidget()])).toBe(a)
    expect(a).toMatch(/^[0-9a-f]{16}$/)

    const relabeled = { ...validModule(), label: { en: "Products", ar: "المنتجات" } }
    expect(appCatalogVersion([relabeled], [validWidget()])).not.toBe(a)
  })

  it("ignores object key order but not array order", () => {
    const flipped = {
      ...validModule(),
      label: { ar: "الأصناف", en: "Items" },
    }
    expect(appCatalogVersion([flipped], [])).toBe(appCatalogVersion([validModule()], []))

    const other: AppModuleCatalogEntry = { ...validModule(), key: "general.units" }
    expect(appCatalogVersion([validModule(), other], [])).not.toBe(
      appCatalogVersion([other, validModule()], [])
    )
  })
})
