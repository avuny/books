import { MODULES, type Localized } from "../modules/registry.js"
import { APP_MODES, GLOBAL_DESTINATIONS } from "../modes/registry.js"
import type { ModeLayout } from "../modes/constants.js"
import type {
  GlobalDestinationDef,
  ModeDestinationDef,
} from "../modes/types.js"
import { DASHBOARD_WIDGETS } from "../dashboard/widgets.js"
import type { DashboardWidgetId } from "../dashboard/constants.js"
import {
  dashboardTranslationsAr,
  dashboardTranslationsEn,
} from "../dashboard/locales/index.js"
import type { ModuleKey } from "../modules/derive.js"
import type { ProductModuleKey } from "../modules/product-modules.js"
import { PERMISSION_CATALOG } from "../role/permission-catalog.js"
import { DASHBOARD_WIDGET_SIZES } from "../dashboard/constants.js"
import {
  APP_CATALOG_ICON_PATTERN,
  APP_CATALOG_PLATFORMS,
  APP_MODULE_KEY_MAX_LENGTH,
  APP_MODULE_KEY_PATTERN,
  APP_MODULE_LABEL_MAX_LENGTH,
  APP_MODULE_DESCRIPTION_MAX_LENGTH,
  APP_MODULE_LAYOUTS,
  APP_MODULE_STATUSES,
  APP_WIDGET_HANDLER_PATTERN,
  APP_WIDGET_KEY_MAX_LENGTH,
  APP_WIDGET_KEY_PATTERN,
} from "./constants.js"
import type {
  AppCatalogReadiness,
  AppModuleCatalogEntry,
  AppWidgetCatalogEntry,
} from "./types.js"

/* ---------- catalog-only fields, per destination / widget ---------- */

export interface AppModuleDetails {
  /** Stable namespaced key. Route-derived where unambiguous; never reused. */
  key: string
  description: Localized
}

const d = (key: string, en: string, ar: string): AppModuleDetails => ({
  key,
  description: { en, ar },
})

const APP_MODULE_DETAILS: Readonly<Record<string, AppModuleDetails>> = {
  "inventory.items": d("general.items", "Catalog of items you buy, sell or keep in stock.", "كتالوج الأصناف التي تشتريها أو تبيعها أو تحتفظ بها في المخزون."),
  "inventory.item-categories": d("general.item-categories", "Groups that classify items.", "مجموعات لتصنيف الأصناف."),
  "inventory.units": d("general.units", "Units of measure for item quantities.", "وحدات قياس كميات الأصناف."),
  "inventory.unit-collections": d("general.unit-collections", "Named sets of related units of measure.", "مجموعات مسماة من وحدات القياس المترابطة."),
  "inventory.warehouses": d("general.warehouses", "Warehouses and locations that hold stock.", "المستودعات والمواقع التي تحتفظ بالمخزون."),
  "inventory.stock-movements": d("general.stock-movements", "History of stock moving in, out and between warehouses.", "سجل حركة المخزون داخل المستودعات وخارجها وبينها."),
  "inventory.adjustments": d("general.inventory-adjustments", "Corrections that set counted stock on record.", "تصحيحات تثبت الكميات المعدودة في السجلات."),
  "inventory.transfers": d("general.inventory-transfers", "Moves of stock between warehouses.", "نقل المخزون بين المستودعات."),
  "inventory.boms": d("general.boms", "Bills of materials that define what an assembly consumes.", "قوائم المواد التي تحدد ما تستهلكه عملية التجميع."),
  "inventory.assembly-orders": d("general.assembly-orders", "Orders that build items from their bills of materials.", "أوامر تجميع الأصناف من قوائم موادها."),
  "inventory.assembly-cost-types": d("general.assembly-cost-types", "Cost categories used when costing assemblies.", "فئات التكاليف المستخدمة في احتساب تكلفة التجميع."),
  "sales.customers": d("general.customers", "Customer records with contacts and balances.", "سجلات العملاء مع جهات الاتصال والأرصدة."),
  "sales.orders": d("general.sales-orders", "Orders customers placed, before invoicing.", "طلبات العملاء قبل الفوترة."),
  "sales.invoices": d("general.sales-invoices", "Invoices issued to customers.", "الفواتير الصادرة للعملاء."),
  "sales.credit-notes": d("general.sales-credit-notes", "Credit notes that reduce what customers owe.", "إشعارات الدائن التي تخفّض ما يستحق على العملاء."),
  "sales.customer-payments": d("general.customer-payments", "Payments received from customers.", "المدفوعات المستلمة من العملاء."),
  "purchasing.vendors": d("general.vendors", "Vendor records with contacts and balances.", "سجلات الموردين مع جهات الاتصال والأرصدة."),
  "purchasing.orders": d("general.purchase-orders", "Orders placed with vendors, before billing.", "الطلبات المقدمة إلى الموردين قبل الفوترة."),
  "purchasing.bills": d("general.vendor-bills", "Bills received from vendors.", "الفواتير المستلمة من الموردين."),
  "purchasing.vendor-payments": d("general.vendor-payments", "Payments made to vendors.", "المدفوعات المسددة إلى الموردين."),
  "crm.leads": d("general.leads", "Potential customers before they qualify.", "العملاء المحتملون قبل تأهيلهم."),
  "crm.opportunities": d("general.opportunities", "Qualified deals in the sales pipeline.", "الصفقات المؤهلة في مسار المبيعات."),
  "crm.follow-ups": d("general.follow-ups", "CRM activities and follow-up tasks.", "أنشطة إدارة العملاء ومهام المتابعة."),
  "crm.campaigns": d("general.campaigns", "Marketing campaigns and their outreach.", "الحملات التسويقية وأنشطة التواصل الخاصة بها."),
  "people.self-service": d("general.self-service", "My HR home: the linked employee's leave, attendance, expenses and profile.", "الصفحة الرئيسية لمواردي البشرية: إجازات الموظف المرتبط وحضوره ومصروفاته وملفه الشخصي."),
  "people.employees": d("general.employees", "Employee records and HR master data.", "سجلات الموظفين وبيانات الموارد البشرية الأساسية."),
  "people.departments": d("general.departments", "Departments in the organization structure.", "الأقسام في الهيكل التنظيمي."),
  "people.positions": d("general.positions", "Job positions employees can hold.", "المناصب الوظيفية التي يشغلها الموظفون."),
  "people.recruitment": d("general.recruitment", "Job openings and the hiring pipeline.", "الشواغر الوظيفية ومسار التوظيف."),
  "people.applicants": d("general.applicants", "Applicants and their applications.", "المتقدمون وطلبات توظيفهم."),
  "people.checklists": d("general.checklists", "Onboarding and offboarding checklists.", "قوائم مهام التعيين والإنهاء."),
  "people.settlements": d("general.settlements", "Final settlements for leaving employees.", "المستحقات النهائية للموظفين المنتهين."),
  "people.reviews": d("general.reviews", "Performance reviews with self and manager sections.", "تقييمات الأداء بأقسام التقييم الذاتي وتقييم المدير."),
  "people.goals": d("general.goals", "Employee goals with weights that total 10000 basis points per cycle.", "أهداف الموظفين بأوزان مجموعها 10000 نقطة أساس لكل دورة."),
  "people.training": d("general.training", "Course catalog, sessions, enrollments and mandatory-course gaps.", "دليل الدورات والجلسات والتسجيلات وفجوات الدورات الإلزامية."),
  "people.certifications": d("general.certifications", "Employee certifications with expiry tracking and in-app reminders.", "شهادات الموظفين مع تتبع الانتهاء والتذكيرات داخل التطبيق."),
  "people.reports": d("general.reports", "HR reports: headcount, turnover, absence, leave liability and certificates.", "تقارير الموارد البشرية: عدد الموظفين والدوران والغياب والتزام الإجازات والشهادات."),
  "people.attendance": d("general.attendance", "Daily attendance records.", "سجلات الحضور اليومية."),
  "people.shifts": d("general.shifts", "Work shifts and schedules.", "الورديات وجداول العمل."),
  "people.holidays": d("general.holidays", "Holiday calendar used by leave and attendance.", "تقويم العطلات المستخدم في الإجازات والحضور."),
  "people.leave-requests": d("general.leave-requests", "Leave requests and their approval.", "طلبات الإجازة والموافقة عليها."),
  "people.leave-types": d("general.leave-types", "Kinds of leave employees can request.", "أنواع الإجازات التي يمكن للموظفين طلبها."),
  "people.expense-claims": d("general.expense-claims", "Expense claims employees submit for reimbursement.", "مطالبات المصروفات التي يقدمها الموظفون لاستردادها."),
  "people.advances-loans": d("general.advances-loans", "Salary advances and loans granted to employees.", "السلف والقروض الممنوحة للموظفين."),
  "global.overview": d("general.overview", "Organization overview and dashboard.", "نظرة عامة على المؤسسة ولوحة المعلومات."),
  "global.settings": d("general.settings", "Organization settings.", "إعدادات المؤسسة."),
  "global.plan": d("general.plan", "Subscription plan and billing.", "خطة الاشتراك والفوترة."),
  "global.suite-controls": d("general.suite-controls", "Suites and feature switches for the organization.", "الوحدات ومفاتيح الميزات للمؤسسة."),
  "global.members": d("general.members", "People who belong to the organization and their roles.", "أعضاء المؤسسة وأدوارهم."),
  "global.roles": d("general.roles", "Roles and the permissions each role grants.", "الأدوار والصلاحيات التي يمنحها كل دور."),
  "global.invitations": d("general.invitations", "Invitations sent to join the organization.", "الدعوات المرسلة للانضمام إلى المؤسسة."),
  "global.tax": d("general.tax", "Tax codes and rates used on documents.", "رموز ومعدلات الضريبة المستخدمة في المستندات."),
}

const w = (en: string, ar: string): { description: Localized } => ({
  description: { en, ar },
})

const APP_WIDGET_DETAILS: Readonly<Record<DashboardWidgetId, { description: Localized }>> = {
  income: w("Total income for the selected period.", "إجمالي الإيرادات للفترة المحددة."),
  expenses: w("Total expenses for the selected period.", "إجمالي المصروفات للفترة المحددة."),
  net_profit: w("Income minus expenses for the selected period.", "الإيرادات ناقص المصروفات للفترة المحددة."),
  cash_on_hand: w("Current balance across cash and bank accounts.", "الرصيد الحالي عبر الحسابات النقدية والبنكية."),
  sales: w("Sales invoiced in the selected period.", "المبيعات المفوترة في الفترة المحددة."),
  purchases: w("Purchases billed in the selected period.", "المشتريات المفوترة في الفترة المحددة."),
  main_chart: w("Monthly income and expenses over time.", "الإيرادات والمصروفات الشهرية عبر الزمن."),
  receivables: w("What customers still owe, by age.", "ما لا يزال مستحقًا على العملاء حسب مدة التأخر."),
  payables: w("What you still owe vendors, by age.", "ما لا يزال مستحقًا للموردين حسب مدة التأخر."),
  cash_breakdown: w("Balance of each cash and bank account.", "رصيد كل حساب نقدي وبنكي."),
  attention: w("Records that need action, like drafts and overdue invoices.", "السجلات التي تحتاج إلى إجراء، مثل المسودات والفواتير المتأخرة."),
  stock_snapshot: w("Stock alerts: items below reorder point or out of stock.", "تنبيهات المخزون: أصناف دون حد إعادة الطلب أو نفدت من المخزون."),
  stock_value: w("Total value of stock on hand.", "القيمة الإجمالية للمخزون المتاح."),
  recent_activity: w("Latest business documents and payments.", "أحدث المستندات والمدفوعات."),
  hr_headcount: w("Counted employees in the organization.", "الموظفون المحسوبون في المؤسسة."),
  hr_absence: w("Absent employee-days in the selected period.", "أيام غياب الموظفين في الفترة المحددة."),
  hr_leave_liability: w("Positive leave balances in exact days.", "أرصدة الإجازات الموجبة بالأيام الدقيقة."),
}

/* ---------- derivation: navigation fields come from the registries ---------- */

/** One destination considered for the catalog, with its mode's layout. */
export interface AppModuleCatalogSource {
  layout: ModeLayout
  dest: ModeDestinationDef | GlobalDestinationDef
}

export interface DerivedAppModuleCatalog {
  entries: AppModuleCatalogEntry[]
  /** Destination id -> catalog key. Consumers that start from a mode's
   * destinations (the seeded default composition, #1184) join through
   * this instead of re-deriving the key rule. */
  keyByDestination: Record<string, string>
}

/**
 * Derive the catalog from destination sources and their catalog-only
 * details. A destination ships when it is ready on EITHER platform
 * (#623 criterion 2: mobile readiness is independent from web): a
 * mobile-ready/web-not destination is admitted with its readiness
 * copied verbatim, exactly like a web-ready/mobile-not one, and the
 * per-platform gates downstream decide where it resolves. Details are
 * required either way; details for a destination ready on neither
 * platform are an error. Sources and details are parameters (defaulting
 * to the shipped registry) so tests can prove both directions with
 * synthetic destinations, since no real destination is mobile-ready yet.
 */
export function deriveAppModuleCatalog(
  sources: readonly AppModuleCatalogSource[] = [
    // BA-D7: the `ga` modes' shipped destinations, then the global
    // destinations. Beta/planned modes (POS, accounting) join when
    // their mode graduates.
    ...APP_MODES.filter((m) => m.status === "ga").flatMap((mode) =>
      mode.destinations.map((dest) => ({ layout: mode.layout, dest }))
    ),
    ...GLOBAL_DESTINATIONS.map((dest) => ({
      layout: "standard" as const,
      dest,
    })),
  ],
  detailsById: Readonly<Record<string, AppModuleDetails>> = APP_MODULE_DETAILS
): DerivedAppModuleCatalog {
  const out: AppModuleCatalogEntry[] = []
  const claimed = new Set<string>()
  const keyByDestination: Record<string, string> = {}
  for (const { layout, dest } of sources) {
    const details = detailsById[dest.id]
    if (!dest.ready.web && !dest.ready.mobile) {
      // Planned destinations are not selectable (SPEC 4.1). They join the
      // catalog only when the page, its data and its tests ship on at
      // least one platform.
      if (details)
        throw new Error(`app-catalog: details for unshipped destination ${dest.id}`)
      continue
    }
    if (!details)
      throw new Error(`app-catalog: destination ${dest.id} has no catalog details`)
    claimed.add(dest.id)
    keyByDestination[dest.id] = details.key
    out.push({
      key: details.key,
      label: dest.label,
      description: details.description,
      icon: dest.icon,
      route: dest.route,
      modules: [dest.module],
      permissionKeys: dest.permissionKeys,
      requiredFeatures: dest.requiredFeatures,
      ready: { web: dest.ready.web, mobile: dest.ready.mobile },
      status: "released",
      layouts: layout === "pos" ? ["pos"] : undefined,
    })
  }
  for (const id of Object.keys(detailsById)) {
    if (!claimed.has(id))
      throw new Error(`app-catalog: details name unknown destination ${id}`)
  }
  return { entries: out, keyByDestination }
}

const kebab = (id: string): string => id.replace(/_/g, "-")

function deriveAppWidgetCatalog(): AppWidgetCatalogEntry[] {
  return DASHBOARD_WIDGETS.map((widget) => {
    const details = APP_WIDGET_DETAILS[widget.id]
    if (!details)
      throw new Error(`app-catalog: widget ${widget.id} has no catalog details`)
    return {
      key: `dashboard.${kebab(widget.id)}`,
      // Labels are the code-owned locale entries both clients already render.
      label: {
        en: dashboardTranslationsEn.widgets[widget.id],
        ar: dashboardTranslationsAr.widgets[widget.id],
      },
      description: details.description,
      handler: `dashboard.${kebab(widget.id)}`,
      access: widget.access,
      ready: { web: true, mobile: false },
      sizes: [widget.size],
      status: "released",
    }
  })
}

/* ---------- derivation: ownership is computed, never copied ---------- */

const uniqueSorted = <T extends string>(values: Iterable<T>): T[] =>
  [...new Set(values)].sort()

/** Products an application module requires, derived from `MODULES[*].product`. */
export function appModuleProducts(
  entry: Pick<AppModuleCatalogEntry, "modules">
): ProductModuleKey[] {
  return uniqueSorted(
    entry.modules.map((m) => MODULES[m].product)
  ) as ProductModuleKey[]
}

const resourceOfPermissionKey = (key: string): string | undefined =>
  key.split(":")[1]?.replace(/-/g, "_")

const productOfResource = (resource: string): ProductModuleKey | undefined =>
  resource in MODULES
    ? MODULES[resource as ModuleKey].product
    : undefined

/** Products a widget requires, derived from the resources its access keys compose. */
export function appWidgetProducts(
  entry: Pick<AppWidgetCatalogEntry, "access">
): ProductModuleKey[] {
  const keys = [...entry.access.keys, ...(entry.access.extra ?? [])]
  return uniqueSorted(
    keys.flatMap((key) => {
      const product = productOfResource(resourceOfPermissionKey(key) ?? "")
      return product ? [product] : []
    })
  ) as ProductModuleKey[]
}

/* ---------- validation ---------- */

export interface AppCatalogProblem {
  /** Which entry is wrong, e.g. `app-module:general.items`. */
  path: string
  problem: string
}

const permissionActionsByResource = new Map<string, readonly string[]>(
  PERMISSION_CATALOG.map((e) => [e.resource, e.actions])
)

const isPlatform = (p: string): p is (typeof APP_CATALOG_PLATFORMS)[number] =>
  (APP_CATALOG_PLATFORMS as readonly string[]).includes(p)

const checkReadiness = (
  add: (problem: string) => void,
  ready: AppCatalogReadiness
): void => {
  const record: Record<string, unknown> = { ...ready }
  for (const p of Object.keys(record)) {
    if (!isPlatform(p)) add(`unknown platform ${p}`)
    else if (typeof record[p] !== "boolean") add(`readiness for ${p} must be boolean`)
  }
  for (const p of APP_CATALOG_PLATFORMS) {
    if (!(p in record)) add(`readiness for ${p} is missing`)
  }
}

const checkLocalized = (
  add: (problem: string) => void,
  field: string,
  value: { en: string; ar: string },
  max: number
): void => {
  if (!value.en.trim() || !value.ar.trim()) add(`${field} needs en and ar`)
  if (value.en.length > max || value.ar.length > max)
    add(`${field} is over ${max} characters`)
}

const checkGrantable = (
  add: (problem: string) => void,
  key: string
): string | undefined => {
  const [action, rawResource] = key.split(":")
  const resource = rawResource?.replace(/-/g, "_")
  const actions = resource ? permissionActionsByResource.get(resource) : undefined
  if (!actions) {
    add(`permission ${key} names an unknown resource`)
    return undefined
  }
  if (!actions.includes(action ?? "")) add(`permission ${key} is not grantable`)
  return resource
}

/** Validate application-module entries. Returns every problem; an empty list is clean. */
export function validateAppModuleCatalog(
  entries: readonly AppModuleCatalogEntry[] = APP_MODULE_CATALOG
): AppCatalogProblem[] {
  const out: AppCatalogProblem[] = []
  const seen = new Set<string>()

  for (const entry of entries) {
    const add = (problem: string) =>
      out.push({ path: `app-module:${entry.key}`, problem })

    if (seen.has(entry.key)) add(`duplicate key ${entry.key}`)
    seen.add(entry.key)
    if (!APP_MODULE_KEY_PATTERN.test(entry.key))
      add(`key must be namespaced lower-kebab (<namespace>.<name>)`)
    if (entry.key.length > APP_MODULE_KEY_MAX_LENGTH)
      add(`key is over ${APP_MODULE_KEY_MAX_LENGTH} characters`)

    checkLocalized((p) => add(p), "label", entry.label, APP_MODULE_LABEL_MAX_LENGTH)
    checkLocalized(
      (p) => add(p),
      "description",
      entry.description,
      APP_MODULE_DESCRIPTION_MAX_LENGTH
    )
    if (!APP_CATALOG_ICON_PATTERN.test(entry.icon)) add(`bad icon ${entry.icon}`)
    if (!entry.route.startsWith("/")) add("route must start with /")

    if (entry.modules.length === 0) add("needs at least one resource module")
    const ownedResources = new Set<string>()
    for (const m of entry.modules) {
      if (!(m in MODULES)) add(`unknown module ${m}`)
      else ownedResources.add(m)
    }

    if (entry.permissionKeys.length === 0) add("needs a permission key")
    for (const key of entry.permissionKeys) {
      const resource = checkGrantable((p) => add(p), key)
      if (resource && !ownedResources.has(resource))
        add(`permission ${key} does not belong to a listed module`)
    }

    if (entry.products !== undefined) {
      const derived = appModuleProducts(entry)
      const declared = uniqueSorted(entry.products)
      if (JSON.stringify(declared) !== JSON.stringify(derived))
        add(
          `declared products [${declared.join(", ")}] do not match the derived set [${derived.join(", ")}]`
        )
    }

    checkReadiness((p) => add(p), entry.ready)

    if (!(APP_MODULE_STATUSES as readonly string[]).includes(entry.status))
      add(`unknown status ${entry.status}`)
    for (const layout of entry.layouts ?? [])
      if (!(APP_MODULE_LAYOUTS as readonly string[]).includes(layout))
        add(`unknown layout ${layout}`)
  }
  return out
}

/** Validate widget entries. Returns every problem; an empty list is clean. */
export function validateAppWidgetCatalog(
  entries: readonly AppWidgetCatalogEntry[] = APP_WIDGET_CATALOG
): AppCatalogProblem[] {
  const out: AppCatalogProblem[] = []
  const seen = new Set<string>()

  for (const entry of entries) {
    const add = (problem: string) =>
      out.push({ path: `widget:${entry.key}`, problem })

    if (seen.has(entry.key)) add(`duplicate key ${entry.key}`)
    seen.add(entry.key)
    if (!APP_WIDGET_KEY_PATTERN.test(entry.key))
      add(`key must be namespaced lower-kebab (<namespace>.<name>)`)
    if (entry.key.length > APP_WIDGET_KEY_MAX_LENGTH)
      add(`key is over ${APP_WIDGET_KEY_MAX_LENGTH} characters`)

    checkLocalized((p) => add(p), "label", entry.label, APP_MODULE_LABEL_MAX_LENGTH)
    checkLocalized(
      (p) => add(p),
      "description",
      entry.description,
      APP_MODULE_DESCRIPTION_MAX_LENGTH
    )
    if (!APP_WIDGET_HANDLER_PATTERN.test(entry.handler))
      add(`bad handler ${entry.handler}`)

    if (entry.access.keys.length === 0) add("needs a permission key")
    for (const key of [...entry.access.keys, ...(entry.access.extra ?? [])])
      checkGrantable((p) => add(p), key)

    checkReadiness((p) => add(p), entry.ready)

    if (entry.sizes.length === 0) add("needs at least one size")
    for (const size of entry.sizes)
      if (!(DASHBOARD_WIDGET_SIZES as readonly string[]).includes(size))
        add(`unknown size ${size}`)

    if (!(APP_MODULE_STATUSES as readonly string[]).includes(entry.status))
      add(`unknown status ${entry.status}`)
  }
  return out
}

/**
 * THE code-owned application-module catalog (SPEC 5.1). One entry per shipped
 * mode destination: the route, labels, icon, permissions and readiness are
 * DERIVED from `APP_MODES` so navigation can never drift from the catalog,
 * and only the catalog-only fields (key, description) live in
 * APP_MODULE_DETAILS below. A destination that ships without a details row -
 * or a details row without a shipped destination - fails at load time.
 * The seed list follows BA-D7: destinations of the `ga` modes ready on
 * either platform (`ready.web || ready.mobile`, #623 criterion 2)
 * plus the global destinations (org overview, settings, members, ...), which
 * are part of the General Business surface. POS is `beta` and accounting is
 * `planned`, so their destinations join when their mode graduates. Keys stay
 * `general.*` until a real industry domain ships (AUDIT-P0 section 4):
 * gym/clinic keys are validated out because their routes do not exist.
 *
 * The seed synchronizes the database snapshot from this list and never
 * hard-deletes a removed key (SPEC 5.3).
 */
const derivedAppModuleCatalog = deriveAppModuleCatalog()

export const APP_MODULE_CATALOG: readonly AppModuleCatalogEntry[] =
  derivedAppModuleCatalog.entries

/** The catalog key each shipped destination maps to (SPEC 5.1). */
export const APP_MODULE_KEY_BY_DESTINATION: Readonly<Record<string, string>> =
  derivedAppModuleCatalog.keyByDestination

/** THE code-owned widget catalog (SPEC 5.2). Same seed and retirement rules. */
export const APP_WIDGET_CATALOG: readonly AppWidgetCatalogEntry[] =
  deriveAppWidgetCatalog()

/* ---------- load-time guard: a broken catalog fails every consumer ---------- */

const shippedProblems = [
  ...validateAppModuleCatalog(),
  ...validateAppWidgetCatalog(),
]
if (shippedProblems.length > 0) {
  throw new Error(
    `app-catalog: the shipped catalog is invalid: ${shippedProblems
      .map((p) => `${p.path} ${p.problem}`)
      .join("; ")}`
  )
}

/* ---------- deterministic catalog version (SPEC 5.3 rule 1) ---------- */

/** JSON with object keys sorted, so the hash depends on content, not key order. */
const canonicalize = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(",")}]`
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    return `{${entries
      .map(([k, v]) => `${JSON.stringify(k)}:${canonicalize(v)}`)
      .join(",")}}`
  }
  return JSON.stringify(value) ?? "undefined"
}

/** FNV-1a 64-bit: tiny, pure and identical in every runtime (no node:crypto in contracts). */
const fnv1a = (input: string): string => {
  let hash = 0xcbf29ce484222325n
  const prime = 0x100000001b3n
  const mask = 0xffffffffffffffffn
  for (let i = 0; i < input.length; i++) {
    hash ^= BigInt(input.charCodeAt(i))
    hash = (hash * prime) & mask
  }
  return hash.toString(16).padStart(16, "0")
}

/**
 * Deterministic version of the complete code-owned catalog (SPEC 5.3 rule 1).
 * Array order is the catalog order and IS hashed: reordering entries is a
 * catalog change. The seed stores this on each snapshot; an unchanged hash
 * makes a seed run idempotent.
 */
export function appCatalogVersion(
  modules: readonly AppModuleCatalogEntry[] = APP_MODULE_CATALOG,
  widgets: readonly AppWidgetCatalogEntry[] = APP_WIDGET_CATALOG
): string {
  return fnv1a(canonicalize({ modules, widgets }))
}
