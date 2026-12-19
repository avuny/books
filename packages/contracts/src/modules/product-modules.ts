import type { Localized } from "./registry.js"

/**
 * Product modules (SPEC 2.1, 2.4): the units a customer understands and can
 * switch on or off. Each groups one or more registry modules; every registry
 * module names its product module via `ModuleSpec.product` (registry.ts), so
 * the grouping itself is derived (catalog.ts), never maintained twice.
 *
 * `platform` (API access, SSO, branding) is deliberately absent: SPEC 2.4
 * makes it feature-only until something enforces it, and a product module
 * with no registry modules and no planned ones would gate nothing.
 *
 * This file holds only product-level metadata and has no runtime dependency
 * on the registry, which lets registry.ts import the ProductModuleKey type
 * without a cycle.
 */

export const PRODUCT_MODULE_KEYS = [
  "core",
  "inventory",
  "inventory_advanced",
  "inventory_costing",
  "purchasing",
  "sales",
  "accounting",
  "assembly",
  "crm",
  "hr_core",
  "hr_attendance",
  "hr_leave",
  "hr_payroll",
  "hr_expenses",
  "hr_recruitment",
  "hr_onboarding",
  "hr_performance",
  "hr_training",
  "hr_self_service",
  "hr_reports",
  "hr_extras",
  "tax",
] as const

export type ProductModuleKey = (typeof PRODUCT_MODULE_KEYS)[number]

export interface SoftDependency {
  module: ProductModuleKey
  /** Why the coupling exists and what degrades when the module is off. */
  reason: string
}

export interface ProductModuleSpec {
  label: Localized
  /** Product modules that must be entitled for this one to work (SPEC 2.4). */
  dependsOn: readonly ProductModuleKey[]
  /**
   * Soft dependencies (SPEC 2.4, confirmed against the import scan in S1-02):
   * the code calls into these modules but works without them - journal
   * posting is skipped with JOURNAL_NOT_POSTED_MODULE_OFF, batch fields stay
   * inactive, and so on. May point back up the dependsOn chain (soft edges
   * never create hard cycles). */
  softDependsOn?: readonly SoftDependency[]
  /** Can the organization owner switch it off while entitled (SPEC 2.1)? */
  switchable: boolean
  /** On for a new organization unless onboarding says otherwise (Q7). */
  defaultOn: boolean
  /** Show locked in the sidebar with an upgrade prompt (Q9). */
  showLocked: boolean
  /**
   * Registry modules not yet built (future specs). Listed so the catalog
   * documents the intended home; they gate nothing until they exist.
   */
  plannedModules?: readonly string[]
}

export const PRODUCT_MODULES = {
  /** Always on, not switchable: identity, membership, roles, audit. */
  core: {
    label: { en: "Core", ar: "الأساس" },
    dependsOn: [],
    softDependsOn: [
      {
        module: "inventory",
        reason:
          "Creating an organization seeds its default warehouse and inventory settings (organization.service -> warehouse.defaults).",
      },
      {
        module: "sales",
        reason:
          "Offline sync promotes captured sales orders, invoices, payments and deliveries through the sales domain services (sync/deps.ts ports); without sales, promotion fails visibly and only checkpoint pull works.",
      },
      {
        module: "accounting",
        reason:
          "Offline sync pre-checks the fiscal period through the accounting service before promoting a capture (sync/deps.ts period port); without accounting the check is skipped and a closed period surfaces mid-saga from the journal write instead.",
      },
      {
        module: "purchasing",
        reason:
          "The sync reference port imports the party module for customer/vendor checks (sync/deps.ts), and party is shared by the sales and purchasing products, so the edge is declared for both.",
      },
    ],
    switchable: false,
    defaultOn: true,
    showLocked: false,
  },
  inventory: {
    label: { en: "Inventory", ar: "المخزون" },
    dependsOn: ["core"],
    softDependsOn: [
      {
        module: "accounting",
        reason:
          "Item opening stock and inventory adjustments post journal entries when Accounting is on (JOURNAL_NOT_POSTED_MODULE_OFF when off).",
      },
      {
        module: "inventory_advanced",
        reason:
          "Batch tracking is woven through items and stock movements; batch fields activate for batch-tracked items (feature.batch_tracking).",
      },
      {
        module: "inventory_costing",
        reason:
          "Opening stock and adjustments consult the costing service; full costing unlocks with the module.",
      },
      {
        module: "tax",
        reason:
          "An item and a category carry a tax class the sales classifier reads (#1654); with Tax off no class is offered and a line resolves as it did before classes existed.",
      },
    ],
    switchable: true,
    defaultOn: true, // Q7: Inventory is on by default.
    showLocked: true,
  },
  inventory_advanced: {
    label: { en: "Advanced inventory", ar: "المخزون المتقدم" },
    dependsOn: ["inventory"],
    softDependsOn: [
      {
        module: "inventory_costing",
        reason: "Inventory transfers consult the costing service for valuation.",
      },
    ],
    switchable: true,
    defaultOn: false,
    showLocked: true,
    // inventory_reservation has contracts and schema but no server module yet.
    plannedModules: ["inventory_reservation"],
  },
  inventory_costing: {
    label: { en: "Inventory costing", ar: "تكلفة المخزون" },
    dependsOn: ["inventory"],
    switchable: true,
    defaultOn: false,
    showLocked: true,
    // Spec in PR #55; the registry module lands with the server module.
    plannedModules: ["inventory_costing"],
  },
  purchasing: {
    label: { en: "Purchasing", ar: "المشتريات" },
    dependsOn: ["inventory"],
    softDependsOn: [
      {
        module: "accounting",
        reason:
          "Vendor bills, vendor payments and purchase receipts post journal entries when Accounting is on (SPEC 2.4).",
      },
      {
        module: "inventory_advanced",
        reason: "Purchase receipts create batches for batch-tracked items.",
      },
      {
        module: "inventory_costing",
        reason: "Purchase receipts feed landed cost into the costing service.",
      },
      {
        module: "tax",
        reason:
          "Purchase orders and vendor bills resolve tax codes, rates and withholding through the tax service (TaxCalculationPort); without tax, lines keep the legacy typed rate.",
      },
    ],
    switchable: true,
    defaultOn: false,
    showLocked: true,
  },
  sales: {
    label: { en: "Sales", ar: "المبيعات" },
    dependsOn: ["inventory"],
    softDependsOn: [
      {
        module: "accounting",
        reason:
          "Sales orders, deliveries, invoices, credit notes and customer payments post journal entries when Accounting is on (SPEC 2.4).",
      },
      {
        module: "inventory_costing",
        reason: "Sales deliveries value outbound stock through the costing service.",
      },
      {
        module: "inventory_advanced",
        reason:
          "Sales orders and deliveries reserve stock through inventory reservation.",
      },
      {
        module: "purchasing",
        reason:
          "Sales orders reference payment terms, which live in the purchasing product (shared party tables, SPEC 2.4).",
      },
      {
        module: "tax",
        reason:
          "Sales orders and invoices resolve tax codes, rates and withholding through the tax service (TaxCalculationPort); without tax, lines keep the legacy typed rate.",
      },
    ],
    switchable: true,
    defaultOn: false,
    showLocked: true,
  },
  accounting: {
    label: { en: "Accounting", ar: "المحاسبة" },
    dependsOn: ["core"],
    switchable: true,
    defaultOn: false,
    showLocked: true,
  },
  /**
   * CRM (LP1, issue #236): standalone product module, dependsOn ["core"]
   * (D-CRM-7 interim, PR #226 proposed, not merged). The Lead flow works
   * with Sales disabled (LEAD-AC7); no Sales document is ever created by
   * lead operations. In no system plan's module list yet — which plan
   * entitles CRM is a commercial decision for the owner.
   */
  crm: {
    label: { en: "CRM", ar: "إدارة العملاء" },
    dependsOn: ["core"],
    softDependsOn: [
      {
        module: "sales",
        reason:
          "Lead create/qualify/convert never creates a Sales document; the flow works with Sales disabled (LEAD-AC7).",
      },
      {
        // LP2 (issue #236): Lead conversion creates the Party customer
        // through the Party service. Party tables serve sales and
        // purchasing, so both edges must be declared for
        // module-deps.test.ts; Lead uses only the CUSTOMER role.
        module: "purchasing",
        reason:
          "Lead conversion creates the Party customer through the Party service; Party is shared by sales and purchasing.",
      },
    ],
    switchable: true,
    // On for a Pro or Max organization: the CRM sidebar entries are module-gated (lead SPEC B), so
    // a default-off module would render no CRM group at all (#949). Free organizations stay locked.
    defaultOn: true,
    showLocked: true,
  },
  assembly: {
    label: { en: "Assembly", ar: "التصنيع" },
    dependsOn: ["inventory_costing"],
    switchable: true,
    defaultOn: false,
    showLocked: true,
    // Single-step assembly (bill of materials, assembly orders, cost types) is built and lives under
    // the Inventory product module, with its monthly quota on every plan. This product module is
    // reserved for the advanced items that do not exist yet: production orders with work in
    // progress (docs/modules/assembly/STAGED-PRODUCTION.md) and disassembly. It gates nothing today.
    plannedModules: ["assembly_production_order", "assembly_disassembly_order"],
  },
  /**
   * HR suite (issue #462, PR 1 Phase 0): 12 independently switchable
   * product modules, shared HR Core, dependencies enforced (D-16).
   * All switchable, defaultOn true, showLocked true, like crm: the HR sidebar
   * entries are module-gated, so a default-off module renders no HR group
   * (#949). Free organizations keep them locked.
   * Each entry lists its registry modules in plannedModules until the
   * PR that adds its MODULES entry moves them out (REGISTRY.md section 2).
   * No MODULES entries are added in this PR, so no HR module gates
   * anything yet.
   */
  hr_core: {
    label: { en: "HR", ar: "الموارد البشرية" },
    dependsOn: ["core"],
    softDependsOn: [
      {
        module: "purchasing",
        reason:
          "Employee records may link to a vendor party (D-HR-2); the link is validated through the party module (employee/deps.ts), and party is shared by the sales and purchasing products, so the edge is declared for both.",
      },
      {
        module: "sales",
        reason:
          "Employee records may link to a party (D-HR-2); the link is validated through the party module (employee/deps.ts), and party is shared by the sales and purchasing products, so the edge is declared for both.",
      },
    ],
    switchable: true,
    defaultOn: true,
    showLocked: true,
  },
  hr_attendance: {
    label: { en: "Attendance", ar: "الحضور" },
    dependsOn: ["hr_core"],
    switchable: true,
    defaultOn: true,
    showLocked: true,
  },
  hr_leave: {
    label: { en: "Leave", ar: "الإجازات" },
    dependsOn: ["hr_core", "hr_attendance"],
    switchable: true,
    defaultOn: true,
    showLocked: true,
  },
  hr_payroll: {
    label: { en: "Payroll", ar: "الرواتب" },
    dependsOn: ["hr_core", "hr_attendance", "hr_leave"],
    softDependsOn: [
      {
        module: "accounting",
        reason:
          "Payroll journals are posted when Accounting is on, and posting is refused with a clear code when off.",
      },
    ],
    switchable: true,
    defaultOn: true,
    showLocked: true,
    plannedModules: [
      "hr_payroll_run",
      "hr_payslip",
      "hr_salary_structure",
      "hr_compensation",
      "hr_rule_set",
    ],
  },
  hr_expenses: {
    label: { en: "Expenses and loans", ar: "المصروفات والقروض" },
    dependsOn: ["hr_core"],
    softDependsOn: [
      {
        module: "hr_payroll",
        reason: "Reimburse and recover through payroll.",
      },
      {
        module: "accounting",
        reason:
          "Expense claims, advances and loans post journal entries when Accounting is on (JOURNAL_NOT_POSTED_MODULE_OFF when off).",
      },
    ],
    switchable: true,
    defaultOn: true,
    showLocked: true,
  },
  hr_recruitment: {
    label: { en: "Recruitment", ar: "التوظيف" },
    dependsOn: ["hr_core"],
    switchable: true,
    defaultOn: true,
    showLocked: true,
  },
  hr_onboarding: {
    label: { en: "Onboarding and exit", ar: "التعيين والإنهاء" },
    dependsOn: ["hr_core"],
    softDependsOn: [
      {
        module: "hr_payroll",
        reason: "Final settlement is calculated through payroll.",
      },
      {
        module: "hr_leave",
        reason: "Final settlement includes leave payout.",
      },
      {
        module: "hr_expenses",
        reason: "Final settlement recovers advances and loans.",
      },
      {
        module: "accounting",
        reason:
          "Final settlement journals are posted when Accounting is on.",
      },
    ],
    switchable: true,
    defaultOn: true,
    showLocked: true,
  },
  hr_performance: {
    label: { en: "Performance", ar: "الأداء" },
    dependsOn: ["hr_core"],
    switchable: true,
    defaultOn: true,
    showLocked: true,
  },
  hr_training: {
    label: { en: "Training", ar: "التدريب" },
    dependsOn: ["hr_core"],
    switchable: true,
    defaultOn: true,
    showLocked: true,
  },
  hr_self_service: {
    label: { en: "My HR", ar: "موارد بشرية الخاصة بي" },
    dependsOn: ["hr_core"],
    // The /me sections delegate to their owning services and hide when
    // the owner is off (R2), so these edges are soft, not hard: the
    // module works with every owner off, showing only the profile
    // section. Declared because the server import scan (S1-02) counts
    // the delegation imports as cross-product edges.
    softDependsOn: [
      {
        module: "hr_leave",
        reason:
          "The /me leave section delegates to the leave service; it hides when leave is off.",
      },
      {
        module: "hr_attendance",
        reason:
          "The /me attendance section and clock in/out delegate to the attendance service; they hide when attendance is off.",
      },
      {
        module: "hr_expenses",
        reason:
          "The /me expenses section delegates to the expenses service; it hides when expenses is off.",
      },
    ],
    switchable: true,
    defaultOn: true,
    showLocked: true,
  },
  hr_reports: {
    label: { en: "HR reports", ar: "تقارير الموارد البشرية" },
    dependsOn: ["hr_core"],
    // Soft edges are the owning modules the reports read through
    // narrow ports (#476, D-REP-6/7): a report whose source module is
    // off is marked unavailable in the catalog and its endpoint
    // refuses HR_REPORT_SOURCE_MODULE_DISABLED; the hub and the
    // hr_core reports (headcount, turnover) keep working. Payroll
    // cost has no edge yet: hr_payroll is not merged (#469), so the
    // report is a gated shell refusing HR_REPORT_SOURCE_UNAVAILABLE
    // after its permission checks. Declared because the server
    // import scan (S1-02) counts the port imports as cross-product
    // edges.
    softDependsOn: [
      {
        module: "hr_attendance",
        reason:
          "The absence report reads attendance, shift and holiday aggregates; it is unavailable when attendance is off.",
      },
      {
        module: "hr_leave",
        reason:
          "The leave-liability report reads leave-ledger balances and approved leave; it is unavailable when leave is off.",
      },
      {
        module: "hr_training",
        reason:
          "The certificates report reads certifications and mandatory-course gaps; it is unavailable when training is off.",
      },
    ],
    switchable: true,
    defaultOn: true,
    showLocked: true,
  },
  hr_extras: {
    label: { en: "HR extras", ar: "إضافات الموارد البشرية" },
    dependsOn: ["hr_core"],
    switchable: true,
    defaultOn: true,
    showLocked: true,
    plannedModules: ["hr_asset", "hr_letter", "hr_disciplinary"],
  },
  /**
   * Tax (issue #479, docs/modules/tax/REGISTRY.md): standalone product
   * module, replaces `feature.tax_rates` (D-TAX-9).
   */
  tax: {
    label: { en: "Tax", ar: "الضرائب" },
    dependsOn: ["core"],
    softDependsOn: [
      {
        module: "accounting",
        reason:
          "Tax posting journals are posted when Accounting is on, and posting is refused with a clear code when off.",
      },
      {
        module: "sales",
        reason:
          "Sales documents consume tax codes and rates resolved by the tax service; without sales there are no sales documents to tax.",
      },
      {
        module: "purchasing",
        reason:
          "Purchasing documents consume tax codes and rates resolved by the tax service; without purchasing there are no purchasing documents to tax.",
      },
    ],
    switchable: true,
    defaultOn: true, // D-TAX-9: on by default for new organizations.
    showLocked: true,
  },
} as const satisfies Record<ProductModuleKey, unknown> as Record<
  ProductModuleKey,
  ProductModuleSpec
>
