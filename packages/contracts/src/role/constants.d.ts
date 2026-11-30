export declare const ROLE_NAME_MIN_LENGTH = 2;
export declare const ROLE_NAME_MAX_LENGTH = 60;
export declare const ROLE_DESCRIPTION_MAX_LENGTH = 500;
export declare const ROLE_SEARCH_MAX_LENGTH = 60;
export declare const ROLE_MAX_STATEMENTS = 200;
export declare const MEMBER_MAX_ROLES = 20;
export declare const ROLE_DEFAULT_PAGE_SIZE = 20;
export declare const ROLE_MAX_PAGE_SIZE = 100;
export declare const PERMISSION_WILDCARD = "*";
export declare const PERMISSION_EFFECTS: readonly ["allow", "deny"];
/** Same rule as ck_role_permission_resource / ck_role_permission_action. */
export declare const PERMISSION_TOKEN_PATTERN: RegExp;
/** Concrete (non-wildcard) token, used for the thing being checked. */
export declare const PERMISSION_CONCRETE_TOKEN_PATTERN: RegExp;
export declare const PERMISSION_RESOURCE_ID_MAX_LENGTH = 128;
/** TODO: merge into AUDIT_EVENT_TYPES if you keep one central registry. */
export declare const ROLE_AUDIT_EVENTS: {
    readonly CREATED: "role.created";
    readonly UPDATED: "role.updated";
    readonly DELETED: "role.deleted";
    readonly MEMBER_ROLES_CHANGED: "organization_user.roles_changed";
};
//# sourceMappingURL=constants.d.ts.map