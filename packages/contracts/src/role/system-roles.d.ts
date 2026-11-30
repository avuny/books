import type { PermissionStatement } from "./rbac.js";
export interface SystemRoleDefinition {
    name: string;
    description: string;
    statements: readonly PermissionStatement[];
}
/**
 * System roles (roles.org_id IS NULL), synced by the `seed:roles` script.
 * Names are the identity: renaming one creates a new role, so treat them as stable keys.
 * Add new ones freely; removing one here never deletes it from the database.
 */
export declare const SYSTEM_ROLES: readonly SystemRoleDefinition[];
//# sourceMappingURL=system-roles.d.ts.map