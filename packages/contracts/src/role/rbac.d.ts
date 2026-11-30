import { PERMISSION_WILDCARD } from "./constants.js";
import type { PermissionAction, PermissionKey, PermissionResource } from "./permission-catalog.js";
/**
 * Pure RBAC rules (no I/O), shared by the server and the web app (sidebar visibility).
 *
 *  - Statements: "ALLOW|DENY <action> on <resource> [<resource_id>]".
 *  - '*' is a wildcard for resource / action / resource_id.
 *  - An explicit DENY beats any ALLOW; no matching statement = implicit deny.
 *  - A statement with a specific resource_id only applies to a check for that same id.
 *    A collection-level check (no id) is only satisfied by '*' statements.
 */
export type PermissionEffect = "allow" | "deny";
/** Typed against the catalog, so it matches the database enum columns. */
export interface PermissionStatement {
    effect: PermissionEffect;
    resource: PermissionResource | typeof PERMISSION_WILDCARD;
    action: PermissionAction | typeof PERMISSION_WILDCARD;
    resourceId: string;
}
export interface PermissionRequest {
    resource: string;
    action: string;
    resourceId?: string;
}
export declare function appliesTo(s: PermissionStatement, req: PermissionRequest): boolean;
/** Deny wins; otherwise any applicable allow grants; otherwise denied. */
export declare function evaluate(statements: readonly PermissionStatement[], req: PermissionRequest): boolean;
/**
 * "update:organization-user" -> { action: "update", resource: "organization_user" }.
 * A catalog-typed key returns catalog-typed tokens (usable directly in a PermissionStatement);
 * a plain string returns plain strings. Throws on malformed keys: a typo in a route should
 * fail loudly, not silently deny.
 */
export declare function parsePermissionKey(key: PermissionKey): {
    action: PermissionAction;
    resource: PermissionResource;
};
export declare function parsePermissionKey(key: string): {
    action: string;
    resource: string;
};
/** What a user may do inside one organization. */
export type EffectivePermissions = {
    kind: "owner";
} | {
    kind: "none";
} | {
    kind: "member";
    orgUserId: string;
    statements: PermissionStatement[];
};
export declare function canAccess(eff: EffectivePermissions, req: PermissionRequest): boolean;
/** Shape the web app receives from "my permissions". */
export interface PermissionSnapshot {
    isOwner: boolean;
    statements: readonly PermissionStatement[];
}
/** `hasPermission(snapshot, "read:organization-user")` for sidebars and buttons. */
export declare function hasPermission(snapshot: PermissionSnapshot, key: string, resourceId?: string): boolean;
/**
 * Privilege-escalation guard: may someone holding `actor` hand out `granted`?
 * Every ALLOW statement of the role must itself be allowed for the actor. Wildcards are
 * compared literally: a statement on resource '*' needs an actor statement on '*'.
 * (Conservative approximation: denies inside `granted` never block, they only restrict.)
 */
export declare function grantsAll(actor: EffectivePermissions, granted: readonly PermissionStatement[]): boolean;
//# sourceMappingURL=rbac.d.ts.map