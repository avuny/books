import { type Hyphenate, type ModuleKey, type PermissionActionOf } from "../modules/index.js";
export interface PermissionCatalogEntry {
    /** snake_case resource token, e.g. "organization_user". */
    resource: string;
    /** The actions a role can be granted on this resource. */
    actions: readonly string[];
    /**
     * true = statements may narrow to one record via `resource_id`.
     * Keep false until a resource has per-record access rules.
     */
    scopable?: boolean;
}
export type PermissionResource = {
    [K in ModuleKey]: [PermissionActionOf<K>] extends [never] ? never : K;
}[ModuleKey];
export type PermissionAction = {
    [K in ModuleKey]: PermissionActionOf<K>;
}[ModuleKey];
/** "create:role" | "update:organization-user" | ... only valid pairs compile. */
export type PermissionKey = {
    [K in ModuleKey]: `${PermissionActionOf<K>}:${Hyphenate<K>}`;
}[ModuleKey];
/** What the "create role" screen lets people pick, and what the server accepts. */
export declare const PERMISSION_CATALOG: readonly PermissionCatalogEntry[];
/** Distinct resources, as a non-empty tuple (what z.enum needs). */
export declare const PERMISSION_RESOURCES: [PermissionResource, ...PermissionResource[]];
/** Distinct actions across all resources, as a non-empty tuple. */
export declare const PERMISSION_ACTIONS: [PermissionAction, ...PermissionAction[]];
export type StatementProblem = {
    index: number;
    reason: "unknown_resource" | "unknown_action" | "resource_id_not_allowed";
};
/**
 * First statement that is not grantable, or null. Used by the API and by the seed script.
 * Takes plain strings on purpose: API input is untrusted. The database stores resource and
 * action as plain text, so this is what checks them, and their pairing.
 */
export declare function findInvalidStatement(statements: readonly {
    resource: string;
    action: string;
    resourceId: string;
}[]): StatementProblem | null;
//# sourceMappingURL=permission-catalog.d.ts.map