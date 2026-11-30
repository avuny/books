import type { ProductModuleKey } from "../modules/product-modules.js";
import type { PermissionKey } from "../role/permission-catalog.js";
import type { DashboardWidgetId, DashboardWidgetSize } from "./constants.js";
/**
 * How a caller qualifies for a widget (SPEC 4, composite rule).
 * - `all`: every key must pass as a collection level check (the widget composes all of them).
 * - `any`: at least one key must pass. The handler then shows only the parts the caller may see
 *   (W7 series, W11 and W14 rows). A total never includes parts the caller cannot see.
 */
export type DashboardWidgetAccess = {
    mode: "all";
    keys: readonly PermissionKey[];
    extra?: readonly PermissionKey[];
} | {
    mode: "any";
    keys: readonly PermissionKey[];
    extra?: readonly PermissionKey[];
};
export interface DashboardWidgetSpec {
    id: DashboardWidgetId;
    access: DashboardWidgetAccess;
    /**
     * Product module that must be `enabled` in the entitlement snapshot. Widgets that mix modules
     * (W7, W11, W14) use `core` here and their handler checks each part's own module.
     */
    product: ProductModuleKey;
    size: DashboardWidgetSize;
}
/**
 * Single source for the server filter, the OpenAPI enum and the web renderer (SPEC 5.2).
 * Array order is the display order. A test checks every key exists in the permission catalog and
 * that every widget id has exactly one entry.
 */
export declare const DASHBOARD_WIDGETS: readonly DashboardWidgetSpec[];
export declare const getDashboardWidget: (id: string) => DashboardWidgetSpec | undefined;
//# sourceMappingURL=widgets.d.ts.map