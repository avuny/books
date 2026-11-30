export declare const RoleErrorCode: {
    readonly ROLE_NOT_FOUND: "ROLE_NOT_FOUND";
    /** Returned by the requirePermission middleware and "my permissions". */
    readonly ROLE_PERMISSION_DENIED: "ROLE_PERMISSION_DENIED";
    readonly ROLE_NAME_TAKEN: "ROLE_NAME_TAKEN";
    readonly ROLE_SYSTEM_READONLY: "ROLE_SYSTEM_READONLY";
    readonly ROLE_IN_USE: "ROLE_IN_USE";
    readonly ROLE_FEATURE_NOT_AVAILABLE: "ROLE_FEATURE_NOT_AVAILABLE";
    readonly ROLE_INVALID_PERMISSION: "ROLE_INVALID_PERMISSION";
    readonly ROLE_MEMBER_NOT_FOUND: "ROLE_MEMBER_NOT_FOUND";
    readonly ROLE_MEMBER_NOT_ASSIGNABLE: "ROLE_MEMBER_NOT_ASSIGNABLE";
    readonly ROLE_ESCALATION_NOT_ALLOWED: "ROLE_ESCALATION_NOT_ALLOWED";
};
export type RoleErrorCode = (typeof RoleErrorCode)[keyof typeof RoleErrorCode];
//# sourceMappingURL=errors.d.ts.map