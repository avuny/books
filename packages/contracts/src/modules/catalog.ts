import { MODULES } from "./registry.js"
import type { ModuleKey } from "./derive.js"
import {
  PRODUCT_MODULES,
  type ProductModuleKey,
  type ProductModuleSpec,
} from "./product-modules.js"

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
  modules: ModuleKey[]
}

/**
 * Load-time guard (S1-02): a cycle in the hard dependency graph makes every
 * consumer of the catalog fail fast - typecheck, build and every test run.
 * Soft edges are excluded on purpose: they may point back up the chain.
 */
const assertAcyclic = (): void => {
  const visiting = new Set<ProductModuleKey>()
  const done = new Set<ProductModuleKey>()
  const visit = (key: ProductModuleKey, trail: string[]): void => {
    if (visiting.has(key)) {
      throw new Error(
        `Product module dependency cycle: ${[...trail, key].join(" -> ")}`
      )
    }
    if (done.has(key)) return
    visiting.add(key)
    for (const dep of PRODUCT_MODULES[key].dependsOn) {
      visit(dep, [...trail, key])
    }
    visiting.delete(key)
    done.add(key)
  }
  for (const key of Object.keys(PRODUCT_MODULES) as ProductModuleKey[]) {
    visit(key, [])
  }
}

const deriveCatalog = (): Record<ProductModuleKey, CatalogEntry> => {
  assertAcyclic()
  const catalog = Object.fromEntries(
    Object.entries(PRODUCT_MODULES).map(([key, spec]) => [
      key,
      { ...spec, dependsOn: [...spec.dependsOn], modules: [] as ModuleKey[] },
    ])
  ) as unknown as Record<ProductModuleKey, CatalogEntry>

  for (const [moduleKey, spec] of Object.entries(MODULES)) {
    const product = catalog[spec.product]
    if (!product) {
      throw new Error(
        `Registry module "${moduleKey}" names unknown product module "${spec.product}"`
      )
    }
    product.modules.push(moduleKey as ModuleKey)
  }
  return catalog
}

export const MODULE_CATALOG: Record<ProductModuleKey, CatalogEntry> =
  deriveCatalog()

/**
 * Whether a product module has anything to present yet (#1556).
 *
 * A module whose catalog entry carries no shipped module - only `plannedModules` - has no screen of
 * its own, so it must not be offered to an organization as a switchable module, and it must not be
 * reported as locked over a feature that gates nothing. `assembly` is the case that matters today:
 * single-step assembly (bills of materials, assembly orders, cost types) is built and belongs to
 * `inventory`, while the `assembly` product module is reserved for production orders with work in
 * progress and for disassembly, neither of which exists. Presenting it as locked told a Free
 * organization that a feature it could use was behind a plan, which is the contradiction QA
 * reproduced between the modules screen and the screens that actually work.
 */
export function isModulePresentable(key: ProductModuleKey): boolean {
  return MODULE_CATALOG[key].modules.length > 0
}
