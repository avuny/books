export declare const ORG_MEMBER_TYPES: readonly ["owner", "managed", "portal"];
export declare const ORG_USERNAME_MIN_LENGTH = 3;
export declare const ORG_USERNAME_MAX_LENGTH = 31;
/** Keep in sync with USERNAME_PATTERN in packages/db/src/schema/_helpers.ts */
export declare const ORG_USERNAME_PATTERN: RegExp;
export declare const ORG_USER_SEARCH_MAX_LENGTH = 64;
export declare const ORG_USER_DEFAULT_PAGE_SIZE = 20;
export declare const ORG_USER_MAX_PAGE_SIZE = 100;
/**
 * Audit event names for this module.
 * TODO: merge into AUDIT_EVENT_TYPES if you keep one central registry.
 */
export declare const ORG_USER_AUDIT_EVENTS: {
    readonly JOINED: "organization_user.joined";
    readonly USERNAME_CHANGED: "organization_user.username_changed";
    readonly DEACTIVATED: "organization_user.deactivated";
    readonly REACTIVATED: "organization_user.reactivated";
    readonly OWNERSHIP_TRANSFERRED: "organization.ownership_transferred";
};
//# sourceMappingURL=constants.d.ts.map