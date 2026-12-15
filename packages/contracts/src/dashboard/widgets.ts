import type { ProductModuleKey } from "../modules/product-modules.js"
import type { PermissionKey } from "../role/permission-catalog.js"
import type { DashboardWidgetId, DashboardWidgetSize } from "./constants.js"

/**
 * How a caller qualifies for a widget (SPEC 4, composite rule).
 * - `all`: every key must pass as a collection level check (the widget composes all of them).
 * - `any`: at least one key must pass. The handler then shows only the parts the caller may see
 *   (W7 series, W11 and W14 rows). A total never includes parts the caller cannot see.
 */
export type DashboardWidgetAccess =
  | { mode: "all"; keys: readonly PermissionKey[]; extra?: readonly PermissionKey[] }
  | { mode: "any"; keys: readonly PermissionKey[]; extra?: readonly PermissionKey[] }

export interface DashboardWidgetSpec {
  id: DashboardWidgetId
  access: DashboardWidgetAccess
  /**
   * Product module that must be `enabled` in the entitlement snapshot. Widgets that mix modules
   * (W7, W11, W14) use `core` here and their handler checks each part's own module.
   */
  product: ProductModuleKey
  /**
   * Source product modules the widget reads from, beyond `product`
   * itself (HR reports widgets, #476 D-REP-13: the absence widget
   * reads hr_attendance AND hr_leave — approved-leave days are an
   * absence input, so leave off omits it too — and the
   * leave-liability widget hr_leave). A
   * widget whose source module is not `enabled` is omitted from the
   * layout exactly like a widget whose own product is off — it must
   * not sit on a default dashboard as a perpetual error card for a
   * module the organization never switched on. The reports hub
   * still names the unavailable source distinctly (catalog
   * SOURCE_MODULE_DISABLED); the dashboard simply does not list
   * the widget until its source is on.
   */
  requires?: readonly ProductModuleKey[]
  size: DashboardWidgetSize
}

const all = (...keys: PermissionKey[]): DashboardWidgetAccess => ({
  mode: "all",
  keys,
})
/**
 * `all` plus optional keys. A caller without an optional key still gets the widget, and the handler
 * sees in `granted` which optional keys the caller holds, so it can show the allowed part with its
 * own label (SPEC 4, composite rule: W5 gross when credit notes are not readable).
 */
const allWith = (
  keys: PermissionKey[],
  extra: PermissionKey[]
): DashboardWidgetAccess => ({ mode: "all", keys, extra })
const anyWith = (
  keys: PermissionKey[],
  extra: PermissionKey[]
): DashboardWidgetAccess => ({ mode: "any", keys, extra })

/**
 * Single source for the server filter, the OpenAPI enum and the web renderer (SPEC 5.2).
 * Array order is the display order. A test checks every key exists in the permission catalog and
 * that every widget id has exactly one entry.
 */
export const DASHBOARD_WIDGETS: readonly DashboardWidgetSpec[] = [
  {
    id: "attention",
    // read:stock-movement alone never shows the widget; it only lets the below reorder row (which
    // composes item and stock) appear for a caller who also holds read:item.
    // read_financial:accounting is an extra, never an access key: the widget stays visible to
    // document readers, but the overdue rows' amounts are money (#1224) and the handler omits
    // them for a caller without the grant.
    access: anyWith(
      [
        "read:sales-invoice",
        "read:vendor-bill",
        "read:purchase-order",
        "read:purchase-receipt",
        "read:sales-delivery",
        "read:item",
        "read:accounting",
      ],
      ["read:stock-movement", "read_financial:accounting"]
    ),
    product: "core",
    size: "third",
  },
  {
    id: "income",
    access: all("read_financial:accounting", "read:accounting"),
    product: "accounting",
    size: "kpi",
  },
  {
    id: "expenses",
    access: all("read_financial:accounting", "read:accounting"),
    product: "accounting",
    size: "kpi",
  },
  {
    id: "net_profit",
    access: all("read_financial:accounting", "read:accounting"),
    product: "accounting",
    size: "kpi",
  },
  {
    id: "cash_on_hand",
    access: all("read_financial:accounting", "read:accounting"),
    product: "accounting",
    size: "kpi",
  },
  {
    id: "sales",
    access: allWith(
      ["read_financial:accounting", "read:sales-invoice"],
      ["read:sales-credit-note"]
    ),
    product: "sales",
    size: "kpi",
  },
  {
    id: "purchases",
    access: all("read_financial:accounting", "read:vendor-bill"),
    product: "purchasing",
    size: "kpi",
  },
  {
    id: "main_chart",
    // The series may come from the ledger or from documents, but the figure itself is money:
    // the financial grant decides whether the chart appears at all.
    access: allWith(
      ["read_financial:accounting"],
      ["read:accounting", "read:sales-invoice", "read:vendor-bill"]
    ),
    product: "core",
    size: "wide",
  },
  {
    id: "receivables",
    access: all("read_financial:accounting", "read:sales-invoice"),
    product: "sales",
    size: "third",
  },
  {
    id: "payables",
    access: all("read_financial:accounting", "read:vendor-bill"),
    product: "purchasing",
    size: "third",
  },
  {
    id: "cash_breakdown",
    access: all("read_financial:accounting", "read:accounting"),
    product: "accounting",
    size: "half",
  },
  {
    id: "stock_snapshot",
    access: all("read:item", "read:stock-movement"),
    product: "inventory",
    size: "third",
  },
  {
    id: "stock_value",
    access: all("read_financial:accounting", "read:accounting"),
    product: "accounting",
    size: "kpi",
  },
  {
    id: "hr_headcount",
    // HR reports widgets (#476, D-REP-13): plain hub read plus the
    // matching per-report key, both required; no money widget.
    access: all("read:hr-report", "read_headcount:hr-report"),
    product: "hr_reports",
    requires: ["hr_core"],
    size: "kpi",
  },
  {
    id: "hr_absence",
    access: all("read:hr-report", "read_absence:hr-report"),
    product: "hr_reports",
    requires: ["hr_attendance", "hr_leave"],
    size: "kpi",
  },
  {
    id: "hr_leave_liability",
    access: all("read:hr-report", "read_leave_liability:hr-report"),
    product: "hr_reports",
    requires: ["hr_leave"],
    size: "kpi",
  },
  {
    id: "recent_activity",
    // The rows stay visible to document readers, but the Amount column is money (#1224):
    // read_financial:accounting is an extra, never an access key, so the handler can null the
    // amounts for a caller without the grant while the documents themselves stay listed.
    access: anyWith(
      [
        "read:sales-invoice",
        "read:vendor-bill",
        "read:customer-payment",
        "read:vendor-payment",
        "read:purchase-receipt",
        "read:sales-delivery",
      ],
      ["read_financial:accounting"]
    ),
    product: "core",
    size: "third",
  },
]

export const getDashboardWidget = (
  id: string
): DashboardWidgetSpec | undefined => DASHBOARD_WIDGETS.find((w) => w.id === id)
