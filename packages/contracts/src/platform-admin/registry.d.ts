/**
 * PLATFORM_MODULES: the registry of platform (back-office) resources and their
 * grantable actions (PLATFORM-ADMIN-SPEC section 8). The platform equivalent of
 * modules/registry.ts for the tenant app, kept deliberately simpler: no sidebar,
 * no events, no scoping. A permission key is `<action>:<resource>`.
 *
 * Every platform API route declares one of these keys (PA-R7); roles hold subsets
 * (PA-R1). platform_role_permissions stores keys as plain text typed from here, so
 * adding a resource or action needs no migration. Never rename or remove a key that
 * has shipped without a migration plan for the roles holding it.
 */
export declare const PLATFORM_MODULES: {
    readonly "platform-admin": readonly ["read", "create", "update", "disable", "reset"];
    readonly "platform-role": readonly ["read", "create", "update", "delete"];
    readonly "platform-plan": readonly ["read", "create", "update", "publish", "publish_now", "retire"];
    readonly "platform-catalog": readonly ["read", "update"];
    readonly "platform-addon": readonly ["read", "create", "update"];
    readonly "platform-organization": readonly ["read", "assign_plan", "override", "extend_trial", "suspend"];
    readonly "platform-user": readonly ["read", "disable", "revoke_sessions"];
    readonly "platform-subscription": readonly ["read", "cancel", "resume", "change"];
    readonly "platform-payment": readonly ["read", "refund", "confirm_manual", "void_invoice"];
    readonly "platform-payment-provider": readonly ["read", "update"];
    readonly "platform-provider-event": readonly ["read", "replay"];
    readonly "platform-job": readonly ["read", "update", "run"];
    readonly "platform-template": readonly ["read", "update"];
    readonly "platform-sidebar": readonly ["read", "update"];
    readonly "platform-permission-catalog": readonly ["read", "update"];
    readonly "platform-audit": readonly ["read", "export"];
    readonly "platform-site": readonly ["read", "update", "publish", "rollback"];
    readonly "platform-media": readonly ["read", "create", "delete"];
    readonly "platform-plan-marketing": readonly ["read", "update"];
    readonly "platform-dashboard": readonly ["read"];
};
export type PlatformResource = keyof typeof PLATFORM_MODULES;
export type PlatformActionOf<R extends PlatformResource> = (typeof PLATFORM_MODULES)[R][number];
export type PlatformAction = PlatformActionOf<PlatformResource>;
/** "publish:platform-plan" | "export:platform-audit" | ... only valid pairs compile. */
export type PlatformPermissionKey = {
    [R in PlatformResource]: `${PlatformActionOf<R>}:${R}`;
}[PlatformResource];
/** Every grantable key, derived from the registry. */
export declare const PLATFORM_PERMISSION_KEYS: readonly PlatformPermissionKey[];
/** PA-R1: a role may only contain permissions that exist in the registry. */
export declare const isPlatformPermissionKey: (key: string) => key is PlatformPermissionKey;
/** First key that is not in the registry, or null. API input is untrusted strings. */
export declare function findInvalidPlatformPermission(keys: readonly string[]): string | null;
//# sourceMappingURL=registry.d.ts.map