import { type PlatformPermissionKey } from "./registry.js";
export interface PlatformBuiltinRoleDefinition {
    /** Stable identity: renaming creates a new role, so treat keys as frozen. */
    key: string;
    name: string;
    description: string;
    permissions: readonly PlatformPermissionKey[];
}
/**
 * Built-in platform roles (PLATFORM-ADMIN-SPEC 3.3, decision Q18). Seeded with
 * is_builtin = true; they can be viewed and cloned, not edited (PA-R5).
 * super_admin holds every key, including new ones the registry gains later.
 */
export declare const PLATFORM_BUILTIN_ROLES: readonly PlatformBuiltinRoleDefinition[];
//# sourceMappingURL=system-roles.d.ts.map