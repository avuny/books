import { z } from "@avuny/zod";
import type { SidebarDto } from "./schemas.js";
/**
 * Sidebar overrides (A3-02, PLATFORM-ADMIN-SPEC section 6). Stored data edited in the platform
 * admin app. Resolution order for a label, icon or position is: override, else registry.
 *
 * An override can only change presentation: label, icon, order and a hidden flag. It is applied
 * to items the permission gate already let through, so it can never add or remove a permission
 * (PA-R15). Hidden removes a link from the sidebar only; the user keeps the permission.
 */
export declare const SidebarOverrideKind: z.ZodEnum<{
    heading: "heading";
    option: "option";
}>;
export type SidebarOverrideKind = z.infer<typeof SidebarOverrideKind>;
export declare const SidebarOverrideSchema: z.ZodObject<{
    kind: z.ZodEnum<{
        heading: "heading";
        option: "option";
    }>;
    name: z.ZodString;
    labelEn: z.ZodNullable<z.ZodString>;
    labelAr: z.ZodNullable<z.ZodString>;
    icon: z.ZodNullable<z.ZodString>;
    sortOrder: z.ZodNullable<z.ZodNumber>;
    hidden: z.ZodNullable<z.ZodBoolean>;
}, z.core.$strip>;
export type SidebarOverride = z.infer<typeof SidebarOverrideSchema>;
/** Keys the registry knows, per kind. Overrides for anything else are rejected or ignored. */
export declare const SIDEBAR_HEADING_NAMES: readonly string[];
export declare const SIDEBAR_OPTION_NAMES: readonly string[];
export declare function isKnownSidebarKey(kind: SidebarOverrideKind, name: string): boolean;
/** Apply overrides to a sidebar the permission gate has already filtered. Pure. */
export declare function applySidebarOverrides(items: SidebarDto, overrides: readonly SidebarOverride[], lang?: string | null): SidebarDto;
//# sourceMappingURL=overrides.d.ts.map