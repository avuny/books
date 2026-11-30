import { z } from "@avuny/zod";
/**
 * Admin and role management contracts (A1-05, PLATFORM-ADMIN-SPEC 3.3 and
 * section 8). Rules PA-R2..PA-R5 (anti-escalation, last super admin, self-edit,
 * built-in immutability) are enforced server-side; the schemas only carry shape.
 */
export declare const PlatformManagementErrorCode: {
    /** The caller lacks the route's required permission (PA-R7). */
    readonly PERMISSION_DENIED: "PERMISSION_DENIED";
    /** PA-R2: granting permissions the caller does not hold, or a non-super-admin
     *  granting super_admin. */
    readonly ESCALATION_DENIED: "ESCALATION_DENIED";
    /** PA-R3: the target is the last active super_admin. */
    readonly LAST_SUPER_ADMIN: "LAST_SUPER_ADMIN";
    /** PA-R4: an admin cannot change their own roles or disable themselves. */
    readonly SELF_EDIT_DENIED: "SELF_EDIT_DENIED";
    /** PA-R5: built-in roles can be viewed and cloned, not edited or deleted. */
    readonly BUILTIN_ROLE_LOCKED: "BUILTIN_ROLE_LOCKED";
    readonly ADMIN_NOT_FOUND: "ADMIN_NOT_FOUND";
    readonly ROLE_NOT_FOUND: "ROLE_NOT_FOUND";
    /** Delete refused while at least one admin holds the role. */
    readonly ROLE_IN_USE: "ROLE_IN_USE";
    readonly ROLE_KEY_TAKEN: "ROLE_KEY_TAKEN";
    /** An admin with the invite's email already exists. */
    readonly ADMIN_EXISTS: "ADMIN_EXISTS";
    /** A usable (unexpired, unaccepted, unrevoked) invite already exists. */
    readonly INVITE_PENDING: "INVITE_PENDING";
    /** Role ids that do not exist, or permissions outside the registry (PA-R1). */
    readonly INVALID_ROLE_IDS: "INVALID_ROLE_IDS";
    readonly INVALID_PERMISSIONS: "INVALID_PERMISSIONS";
};
export type PlatformManagementErrorCode = (typeof PlatformManagementErrorCode)[keyof typeof PlatformManagementErrorCode];
export declare const PlatformInviteAdminSchema: z.ZodObject<{
    email: z.ZodString;
    roleIds: z.ZodArray<z.ZodString>;
}, z.core.$strip>;
export type PlatformInviteAdminInput = z.infer<typeof PlatformInviteAdminSchema>;
export declare const PlatformInviteAdminResponseSchema: z.ZodObject<{
    inviteId: z.ZodString;
    inviteUrl: z.ZodString;
    expiresAt: z.ZodString;
}, z.core.$strip>;
export type PlatformInviteAdminResponse = z.infer<typeof PlatformInviteAdminResponseSchema>;
export declare const PlatformAdminListQuerySchema: z.ZodObject<{
    cursor: z.ZodOptional<z.ZodString>;
    limit: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    status: z.ZodOptional<z.ZodEnum<{
        active: "active";
        invited: "invited";
        disabled: "disabled";
    }>>;
}, z.core.$strip>;
export type PlatformAdminListQuery = z.infer<typeof PlatformAdminListQuerySchema>;
export declare const PlatformAdminListResponseSchema: z.ZodObject<{
    admins: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        email: z.ZodString;
        name: z.ZodString;
        status: z.ZodEnum<{
            active: "active";
            invited: "invited";
            disabled: "disabled";
        }>;
        roles: z.ZodArray<z.ZodString>;
        lastLoginAt: z.ZodNullable<z.ZodString>;
        totpEnabledAt: z.ZodNullable<z.ZodString>;
        createdAt: z.ZodString;
    }, z.core.$strip>>;
    nextCursor: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type PlatformAdminListResponse = z.infer<typeof PlatformAdminListResponseSchema>;
export declare const PlatformUpdateAdminSchema: z.ZodObject<{
    name: z.ZodString;
}, z.core.$strip>;
export type PlatformUpdateAdminInput = z.infer<typeof PlatformUpdateAdminSchema>;
/** Empty array allowed: an admin may hold no roles at all (they can do nothing). */
export declare const PlatformSetAdminRolesSchema: z.ZodObject<{
    roleIds: z.ZodArray<z.ZodString>;
}, z.core.$strip>;
export type PlatformSetAdminRolesInput = z.infer<typeof PlatformSetAdminRolesSchema>;
export declare const PLATFORM_ROLE_KEY_PATTERN: RegExp;
export declare const PlatformCreateRoleSchema: z.ZodObject<{
    key: z.ZodString;
    name: z.ZodString;
    description: z.ZodOptional<z.ZodString>;
    permissions: z.ZodArray<z.ZodString>;
}, z.core.$strip>;
export type PlatformCreateRoleInput = z.infer<typeof PlatformCreateRoleSchema>;
export declare const PlatformUpdateRoleSchema: z.ZodObject<{
    name: z.ZodOptional<z.ZodString>;
    description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    permissions: z.ZodOptional<z.ZodArray<z.ZodString>>;
}, z.core.$strip>;
export type PlatformUpdateRoleInput = z.infer<typeof PlatformUpdateRoleSchema>;
export declare const PlatformCloneRoleSchema: z.ZodObject<{
    key: z.ZodString;
    name: z.ZodString;
    description: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type PlatformCloneRoleInput = z.infer<typeof PlatformCloneRoleSchema>;
export declare const PlatformRoleDtoSchema: z.ZodObject<{
    id: z.ZodString;
    key: z.ZodString;
    name: z.ZodString;
    description: z.ZodNullable<z.ZodString>;
    isBuiltin: z.ZodBoolean;
    permissions: z.ZodArray<z.ZodString>;
    adminCount: z.ZodNumber;
    createdAt: z.ZodString;
}, z.core.$strip>;
export type PlatformRoleDto = z.infer<typeof PlatformRoleDtoSchema>;
//# sourceMappingURL=management.d.ts.map