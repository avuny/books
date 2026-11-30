import { PRODUCT_MODULES, PRODUCT_MODULE_KEYS, } from "../modules/product-modules.js";
export const ENTITLEMENT_MODULE_CATALOG = PRODUCT_MODULE_KEYS.filter((k) => PRODUCT_MODULES[k].switchable).map((k, i) => ({
    key: `module.${k}`,
    moduleKey: k,
    label: PRODUCT_MODULES[k].label.en,
    enforcedBy: null,
    defaultOn: PRODUCT_MODULES[k].defaultOn,
    showLocked: PRODUCT_MODULES[k].showLocked,
    sort: (i + 1) * 10,
}));
export const ENTITLEMENT_FEATURE_CATALOG = [];
export const ENTITLEMENT_LIMIT_CATALOG = [];
