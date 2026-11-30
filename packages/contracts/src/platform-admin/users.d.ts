import { z } from "@avuny/zod";
/**
 * Tenant users screens (A4-03). Identity, organizations, roles, status and last sign-in. No
 * password hash, token or session secret is ever returned (PA-R11). Replaces the old /admin routes.
 */
export declare const PlatformUserErrorCode: {
    readonly USER_NOT_FOUND: "USER_NOT_FOUND";
    readonly INVALID_CURSOR: "INVALID_CURSOR";
    readonly ALREADY_DISABLED: "ALREADY_DISABLED";
    readonly NOT_DISABLED: "NOT_DISABLED";
    /** Users that hold the legacy `admin` platform role cannot be disabled from here. */
    readonly PROTECTED_USER: "PROTECTED_USER";
};
export type PlatformUserErrorCode = (typeof PlatformUserErrorCode)[keyof typeof PlatformUserErrorCode];
export declare const PlatformUserListQuerySchema: z.ZodObject<{
    search: z.ZodOptional<z.ZodString>;
    status: z.ZodOptional<z.ZodEnum<{
        active: "active";
        suspended: "suspended";
    }>>;
    limit: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    cursor: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type PlatformUserListQuery = z.infer<typeof PlatformUserListQuerySchema>;
export declare const PlatformUserListItemSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    email: z.ZodNullable<z.ZodString>;
    status: z.ZodString;
    lastSignInAt: z.ZodNullable<z.ZodString>;
    organizationCount: z.ZodNumber;
    createdAt: z.ZodString;
}, z.core.$strip>;
export type PlatformUserListItem = z.infer<typeof PlatformUserListItemSchema>;
export declare const PlatformUserListSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        name: z.ZodString;
        email: z.ZodNullable<z.ZodString>;
        status: z.ZodString;
        lastSignInAt: z.ZodNullable<z.ZodString>;
        organizationCount: z.ZodNumber;
        createdAt: z.ZodString;
    }, z.core.$strip>>;
    nextCursor: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type PlatformUserList = z.infer<typeof PlatformUserListSchema>;
export declare const PlatformUserDetailSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    email: z.ZodNullable<z.ZodString>;
    status: z.ZodString;
    lastSignInAt: z.ZodNullable<z.ZodString>;
    organizationCount: z.ZodNumber;
    createdAt: z.ZodString;
    suspendedAt: z.ZodNullable<z.ZodString>;
    suspendedReason: z.ZodNullable<z.ZodString>;
    lastActiveAt: z.ZodNullable<z.ZodString>;
    identifiers: z.ZodArray<z.ZodObject<{
        type: z.ZodString;
        value: z.ZodString;
        isPrimary: z.ZodBoolean;
        verified: z.ZodBoolean;
    }, z.core.$strip>>;
    memberships: z.ZodArray<z.ZodObject<{
        organizationId: z.ZodString;
        organizationCode: z.ZodString;
        organizationName: z.ZodString;
        type: z.ZodString;
        isActive: z.ZodBoolean;
        roles: z.ZodArray<z.ZodString>;
    }, z.core.$strip>>;
    activeSessions: z.ZodNumber;
}, z.core.$strip>;
export type PlatformUserDetail = z.infer<typeof PlatformUserDetailSchema>;
export declare const PlatformUserParamsSchema: z.ZodObject<{
    userId: z.ZodString;
}, z.core.$strip>;
export declare const PlatformDisableUserSchema: z.ZodObject<{
    reason: z.ZodString;
}, z.core.$strip>;
export type PlatformDisableUser = z.infer<typeof PlatformDisableUserSchema>;
export declare const PlatformRevokedSessionsSchema: z.ZodObject<{
    revoked: z.ZodNumber;
}, z.core.$strip>;
//# sourceMappingURL=users.d.ts.map