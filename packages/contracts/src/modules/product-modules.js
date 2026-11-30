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
];
export const PRODUCT_MODULES = {
    /** Always on, not switchable: identity, membership, roles, audit. */
    core: {
        label: { en: "Core", ar: "الأساس" },
        dependsOn: [],
        softDependsOn: [
            {
                module: "inventory",
                reason: "Creating an organization seeds its default warehouse and inventory settings (organization.service -> warehouse.defaults).",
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
                reason: "Item opening stock and inventory adjustments post journal entries when Accounting is on (JOURNAL_NOT_POSTED_MODULE_OFF when off).",
            },
            {
                module: "inventory_advanced",
                reason: "Batch tracking is woven through items and stock movements; batch fields activate for batch-tracked items (feature.batch_tracking).",
            },
            {
                module: "inventory_costing",
                reason: "Opening stock and adjustments consult the costing service; full costing unlocks with the module.",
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
                reason: "Vendor bills, vendor payments and purchase receipts post journal entries when Accounting is on (SPEC 2.4).",
            },
            {
                module: "inventory_advanced",
                reason: "Purchase receipts create batches for batch-tracked items.",
            },
            {
                module: "inventory_costing",
                reason: "Purchase receipts feed landed cost into the costing service.",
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
                reason: "Sales orders, deliveries, invoices, credit notes and customer payments post journal entries when Accounting is on (SPEC 2.4).",
            },
            {
                module: "inventory_costing",
                reason: "Sales deliveries value outbound stock through the costing service.",
            },
            {
                module: "inventory_advanced",
                reason: "Sales orders and deliveries reserve stock through inventory reservation.",
            },
            {
                module: "purchasing",
                reason: "Sales orders reference payment terms, which live in the purchasing product (shared party tables, SPEC 2.4).",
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
                reason: "Lead create/qualify/convert never creates a Sales document; the flow works with Sales disabled (LEAD-AC7).",
            },
            {
                // LP2 (issue #236): Lead conversion creates the Party customer
                // through the Party service. Party tables serve sales and
                // purchasing, so both edges must be declared for
                // module-deps.test.ts; Lead uses only the CUSTOMER role.
                module: "purchasing",
                reason: "Lead conversion creates the Party customer through the Party service; Party is shared by sales and purchasing.",
            },
        ],
        switchable: true,
        defaultOn: false,
        showLocked: true,
    },
    assembly: {
        label: { en: "Assembly", ar: "التصنيع" },
        dependsOn: ["inventory_costing"],
        switchable: true,
        defaultOn: false,
        showLocked: true,
        plannedModules: ["assembly", "bill_of_materials"],
    },
};
