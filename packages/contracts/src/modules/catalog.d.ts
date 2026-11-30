import type { ModuleKey } from "./derive.js";
import { type ProductModuleKey, type ProductModuleSpec } from "./product-modules.js";
/**
 * MODULE_CATALOG (SPEC 2.2, 2.4; S1-01): the code-level truth of what exists
 * commercially. Derived from the registry by scanning each module's `product`
 * key, so a registry module can never land without a product home and the
 * grouping can never drift from the registry.
 *
 * The commercial layer (plans, entitlements) may only reference these keys.
 */
export interface CatalogEntry extends ProductModuleSpec {
    /** Registry modules grouped under this product module, in registry order. */
    modules: ModuleKey[];
}
export declare const MODULE_CATALOG: Record<ProductModuleKey, CatalogEntry>;
//# sourceMappingURL=catalog.d.ts.map