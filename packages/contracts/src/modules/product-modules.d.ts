import type { Localized } from "./registry.js";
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
export declare const PRODUCT_MODULE_KEYS: readonly ["core", "inventory", "inventory_advanced", "inventory_costing", "purchasing", "sales", "accounting", "assembly", "crm"];
export type ProductModuleKey = (typeof PRODUCT_MODULE_KEYS)[number];
export interface SoftDependency {
    module: ProductModuleKey;
    /** Why the coupling exists and what degrades when the module is off. */
    reason: string;
}
export interface ProductModuleSpec {
    label: Localized;
    /** Product modules that must be entitled for this one to work (SPEC 2.4). */
    dependsOn: readonly ProductModuleKey[];
    /**
     * Soft dependencies (SPEC 2.4, confirmed against the import scan in S1-02):
     * the code calls into these modules but works without them - journal
     * posting is skipped with JOURNAL_NOT_POSTED_MODULE_OFF, batch fields stay
     * inactive, and so on. May point back up the dependsOn chain (soft edges
     * never create hard cycles). */
    softDependsOn?: readonly SoftDependency[];
    /** Can the organization owner switch it off while entitled (SPEC 2.1)? */
    switchable: boolean;
    /** On for a new organization unless onboarding says otherwise (Q7). */
    defaultOn: boolean;
    /** Show locked in the sidebar with an upgrade prompt (Q9). */
    showLocked: boolean;
    /**
     * Registry modules not yet built (future specs). Listed so the catalog
     * documents the intended home; they gate nothing until they exist.
     */
    plannedModules?: readonly string[];
}
export declare const PRODUCT_MODULES: Record<ProductModuleKey, ProductModuleSpec>;
//# sourceMappingURL=product-modules.d.ts.map