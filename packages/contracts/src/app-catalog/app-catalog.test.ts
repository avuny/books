import { describe, expect, it } from "vitest"
import {
  APP_MODULE_CATALOG,
  APP_WIDGET_CATALOG,
  appCatalogVersion,
  appModuleProducts,
  appWidgetProducts,
  validateAppModuleCatalog,
  validateAppWidgetCatalog,
} from "./catalog.js"
import type {
  AppModuleCatalogEntry,
  AppWidgetCatalogEntry,
} from "./types.js"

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
  it("validate clean (empty until #618 confirms the mapping)", () => {
    expect(validateAppModuleCatalog()).toEqual([])
    expect(validateAppWidgetCatalog()).toEqual([])
    expect(APP_MODULE_CATALOG).toEqual([])
    expect(APP_WIDGET_CATALOG).toEqual([])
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
