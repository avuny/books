import type { PgDatabase } from "drizzle-orm/pg-core";
import { PERMISSION_ACTIONS, PERMISSION_RESOURCES, PERMISSION_WILDCARD, SYSTEM_ROLES, type PermissionAction, type PermissionEffect, type PermissionResource, type PermissionStatement, type SystemRoleDefinition } from "@avuny/contracts";
export { PERMISSION_ACTIONS, PERMISSION_RESOURCES, PERMISSION_WILDCARD, SYSTEM_ROLES, type PermissionAction, type PermissionEffect, type PermissionResource, type PermissionStatement, type SystemRoleDefinition, };
export type SeedPermissionsResult = {
    systemRoles: number;
    insertedPermissions: number;
    deletedPermissions: number;
    removedInvalidCatalogPermissions: number;
};
/**
 * Reconcile the database with the contracts permission catalog and system-role definitions.
 * Safe to run repeatedly: unchanged permission rows are left untouched.
 *
 * Pass the application's Drizzle database instance, for example:
 *   await seedPermissions(db)
 */
export declare function seedPermissions(db: PgDatabase<any, any>, definitions?: readonly SystemRoleDefinition[]): Promise<SeedPermissionsResult>;
//# sourceMappingURL=permissions.seed.d.ts.map