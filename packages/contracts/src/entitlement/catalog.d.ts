/**
 * The entitlement catalog as defined in code (PLATFORM-ADMIN-SPEC 4.1). The seed syncs it into the
 * `catalog_*` tables. Keys are added here only together with the code that enforces them (SPEC 2.4,
 * R7), so `ENTITLEMENT_FEATURE_CATALOG` and `ENTITLEMENT_LIMIT_CATALOG` start empty. What a plan includes, and the values of
 * features and limits per plan, are data configured in the admin app, not listed here.
 */
export interface CatalogModuleDefinition {
    /** `module.<key>` */
    key: string;
    moduleKey: string;
    label: string;
    /** Where the module is enforced (route group, middleware), for the admin matrix. */
    enforcedBy: string | null;
    defaultOn: boolean;
    showLocked: boolean;
    sort: number;
}
export interface CatalogFeatureDefinition {
    /** `feature.<name>` */
    key: string;
    label: string;
    valueType: "boolean" | "enum";
    /** Ordered, lowest first. Required for `enum`. */
    enumValues?: readonly string[];
    defaultValue: boolean | string;
    enforcedBy: string | null;
    sort: number;
}
export interface CatalogLimitDefinition {
    /** `limit.<name>` */
    key: string;
    label: string;
    unit: string;
    scope?: string | null;
    /** -1 = unlimited. */
    defaultValue: number;
    enforcedBy: string | null;
    sort: number;
}
export declare const ENTITLEMENT_MODULE_CATALOG: readonly CatalogModuleDefinition[];
export declare const ENTITLEMENT_FEATURE_CATALOG: readonly CatalogFeatureDefinition[];
export declare const ENTITLEMENT_LIMIT_CATALOG: readonly CatalogLimitDefinition[];
//# sourceMappingURL=catalog.d.ts.map