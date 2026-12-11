import { describe, expect, it } from "vitest"
import en from "./locales/en.json" with { type: "json" }
import ar from "./locales/ar.json" with { type: "json" }
import { PERMISSION_CATALOG, parsePermissionKey } from "../role/index.js"
import { PRODUCT_MODULE_KEYS } from "../modules/product-modules.js"
import { DASHBOARD_WIDGET_IDS } from "./constants.js"
import { DashboardErrorCode } from "./errors.js"
import { DASHBOARD_WIDGETS, getDashboardWidget } from "./widgets.js"

const leafPaths = (obj: Record<string, unknown>, prefix = ""): string[] =>
  Object.entries(obj).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key
    return value !== null && typeof value === "object"
      ? leafPaths(value as Record<string, unknown>, path)
      : [path]
  })

describe("dashboard widget registry", () => {
  it("has exactly one entry per widget id", () => {
    const ids = DASHBOARD_WIDGETS.map((w) => w.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect([...ids].sort()).toEqual([...DASHBOARD_WIDGET_IDS].sort())
  })

  it("every required permission key exists in the permission catalog", () => {
    for (const widget of DASHBOARD_WIDGETS) {
      expect(widget.access.keys.length).toBeGreaterThan(0)
      for (const key of [...widget.access.keys, ...(widget.access.extra ?? [])]) {
        const { resource, action } = parsePermissionKey(key)
        const entry = PERMISSION_CATALOG.find((e) => e.resource === resource)
        expect(entry, `${widget.id}: unknown resource in ${key}`).toBeTruthy()
        expect(
          entry?.actions,
          `${widget.id}: ${key} is not grantable`
        ).toContain(action)
      }
    }
  })

  it("every widget names a real product module", () => {
    for (const widget of DASHBOARD_WIDGETS) {
      expect(PRODUCT_MODULE_KEYS).toContain(widget.product)
    }
  })

  it("HR widgets name their source module in requires (#476 D-REP-13)", () => {
    // Source-off widgets are omitted from the layout, never error
    // cards; every requires entry must be a real product module.
    for (const widget of DASHBOARD_WIDGETS) {
      for (const required of widget.requires ?? []) {
        expect(PRODUCT_MODULE_KEYS, widget.id).toContain(required)
      }
    }
    expect(getDashboardWidget("hr_headcount")?.requires).toEqual(["hr_core"])
    // Absence derives from attendance AND approved leave, so both
    // sources gate the widget (CI fix round 3).
    expect(getDashboardWidget("hr_absence")?.requires).toEqual([
      "hr_attendance",
      "hr_leave",
    ])
    expect(getDashboardWidget("hr_leave_liability")?.requires).toEqual([
      "hr_leave",
    ])
  })

  it("composite widgets need all of their inputs (SPEC composite rule)", () => {
    expect(getDashboardWidget("stock_snapshot")?.access).toEqual({
      mode: "all",
      keys: ["read:item", "read:stock-movement"],
    })
  })

  it("every money figure needs the financial grant (#1182)", () => {
    const financial = "read_financial:accounting" as const
    for (const id of [
      "income",
      "expenses",
      "net_profit",
      "cash_on_hand",
      "cash_breakdown",
      "stock_value",
    ] as const) {
      expect(getDashboardWidget(id)?.access).toEqual({
        mode: "all",
        keys: [financial, "read:accounting"],
      })
    }
    expect(getDashboardWidget("sales")?.access).toEqual({
      mode: "all",
      keys: [financial, "read:sales-invoice"],
      extra: ["read:sales-credit-note"],
    })
    expect(getDashboardWidget("purchases")?.access).toEqual({
      mode: "all",
      keys: [financial, "read:vendor-bill"],
    })
    expect(getDashboardWidget("payables")?.access).toEqual({
      mode: "all",
      keys: [financial, "read:vendor-bill"],
    })
    expect(getDashboardWidget("receivables")?.access).toEqual({
      mode: "all",
      keys: [financial, "read:sales-invoice"],
    })
    expect(getDashboardWidget("main_chart")?.access).toEqual({
      mode: "all",
      keys: [financial],
      extra: ["read:accounting", "read:sales-invoice", "read:vendor-bill"],
    })
  })

  it("the financial action is its own catalog action, not a read", () => {
    const accounting = PERMISSION_CATALOG.find((e) => e.resource === "accounting")
    expect(accounting?.actions).toContain("read")
    expect(accounting?.actions).toContain("read_financial")
  })
})

describe("dashboard locales", () => {
  it("en and ar have identical keys", () => {
    expect(leafPaths(ar).sort()).toEqual(leafPaths(en).sort())
  })
  it("every error code and widget has a translation in both locales", () => {
    for (const code of Object.values(DashboardErrorCode)) {
      expect((en.errors as Record<string, string>)[code]).toBeTruthy()
      expect((ar.errors as Record<string, string>)[code]).toBeTruthy()
    }
    for (const id of DASHBOARD_WIDGET_IDS) {
      expect((en.widgets as Record<string, string>)[id]).toBeTruthy()
      expect((ar.widgets as Record<string, string>)[id]).toBeTruthy()
    }
  })
})
