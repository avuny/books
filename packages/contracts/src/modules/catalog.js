import { MODULES } from "./registry.js";
import { PRODUCT_MODULES, } from "./product-modules.js";
/**
 * Load-time guard (S1-02): a cycle in the hard dependency graph makes every
 * consumer of the catalog fail fast - typecheck, build and every test run.
 * Soft edges are excluded on purpose: they may point back up the chain.
 */
const assertAcyclic = () => {
    const visiting = new Set();
    const done = new Set();
    const visit = (key, trail) => {
        if (visiting.has(key)) {
            throw new Error(`Product module dependency cycle: ${[...trail, key].join(" -> ")}`);
        }
        if (done.has(key))
            return;
        visiting.add(key);
        for (const dep of PRODUCT_MODULES[key].dependsOn) {
            visit(dep, [...trail, key]);
        }
        visiting.delete(key);
        done.add(key);
    };
    for (const key of Object.keys(PRODUCT_MODULES)) {
        visit(key, []);
    }
};
const deriveCatalog = () => {
    assertAcyclic();
    const catalog = Object.fromEntries(Object.entries(PRODUCT_MODULES).map(([key, spec]) => [
        key,
        { ...spec, dependsOn: [...spec.dependsOn], modules: [] },
    ]));
    for (const [moduleKey, spec] of Object.entries(MODULES)) {
        const product = catalog[spec.product];
        if (!product) {
            throw new Error(`Registry module "${moduleKey}" names unknown product module "${spec.product}"`);
        }
        product.modules.push(moduleKey);
    }
    return catalog;
};
export const MODULE_CATALOG = deriveCatalog();
