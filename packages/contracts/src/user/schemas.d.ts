import { z } from "@avuny/zod";
export { IdentifierSchema } from "../common/index.js";
/**
 * Public-facing and auth identifiers now strictly validate emails.
 * Retained for backwards compatibility across existing module imports.
 */
export declare const IdentifierValueSchema: z.ZodString;
/** Public-facing identifier for sign-up / OTP sends (strictly email). */
export declare const EmailOrPhoneSchema: z.ZodString;
export declare const VerifyOtpBodySchema: z.ZodObject<{
    challengeId: z.ZodString;
    code: z.ZodString;
}, z.core.$strip>;
export declare const VerifyOtpResponseSchema: z.ZodObject<{
    verificationToken: z.ZodString;
    expiresAt: z.ZodString;
}, z.core.$strip>;
export declare const SendOtpResponseSchema: z.ZodObject<{
    challengeId: z.ZodString;
    expiresAt: z.ZodString;
    resendAvailableAt: z.ZodString;
}, z.core.$strip>;
export declare const SignUpSendOtpBodySchema: z.ZodObject<{
    identifier: z.ZodString;
}, z.core.$strip>;
export declare const SignUpBodySchema: z.ZodObject<{
    identifier: z.ZodString;
    name: z.ZodString;
    password: z.ZodString;
    verificationToken: z.ZodString;
}, z.core.$strip>;
export type SignUpBody = z.infer<typeof SignUpBodySchema>;
export declare const SignInBodySchema: z.ZodObject<{
    identifier: z.ZodString;
    password: z.ZodString;
}, z.core.$strip>;
export type SignInBody = z.infer<typeof SignInBodySchema>;
export declare const RefreshBodySchema: z.ZodDefault<z.ZodOptional<z.ZodObject<{
    refreshToken: z.ZodOptional<z.ZodString>;
}, z.core.$strip>>>;
export type RefreshBody = z.infer<typeof RefreshBodySchema>;
export declare const TokensSchema: z.ZodObject<{
    accessToken: z.ZodString;
    accessTokenExpiresAt: z.ZodString;
    refreshToken: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type Tokens = z.infer<typeof TokensSchema>;
/** Minimal user profile returned with auth responses. */
export declare const AuthUserSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    identifier: z.ZodString;
    identifierType: z.ZodEnum<{
        email: "email";
        phone: "phone";
        username: "username";
    }>;
    avatarUrl: z.ZodNullable<z.ZodString>;
    platformRole: z.ZodEnum<{
        user: "user";
        admin: "admin";
        support: "support";
    }>;
}, z.core.$strip>;
export type AuthUser = z.infer<typeof AuthUserSchema>;
export declare const AuthResponseSchema: z.ZodObject<{
    user: z.ZodObject<{
        id: z.ZodString;
        name: z.ZodString;
        identifier: z.ZodString;
        identifierType: z.ZodEnum<{
            email: "email";
            phone: "phone";
            username: "username";
        }>;
        avatarUrl: z.ZodNullable<z.ZodString>;
        platformRole: z.ZodEnum<{
            user: "user";
            admin: "admin";
            support: "support";
        }>;
    }, z.core.$strip>;
    tokens: z.ZodObject<{
        accessToken: z.ZodString;
        accessTokenExpiresAt: z.ZodString;
        refreshToken: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
}, z.core.$strip>;
export type AuthResponse = z.infer<typeof AuthResponseSchema>;
export declare const RefreshResponseSchema: z.ZodObject<{
    tokens: z.ZodObject<{
        accessToken: z.ZodString;
        accessTokenExpiresAt: z.ZodString;
        refreshToken: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
}, z.core.$strip>;
export type RefreshResponse = z.infer<typeof RefreshResponseSchema>;
export declare const ChangePasswordBodySchema: z.ZodObject<{
    currentPassword: z.ZodString;
    newPassword: z.ZodString;
}, z.core.$strip>;
export declare const ForgotPasswordSendOtpBodySchema: z.ZodObject<{
    identifier: z.ZodString;
}, z.core.$strip>;
export declare const ForgotPasswordResetBodySchema: z.ZodObject<{
    verificationToken: z.ZodString;
    newPassword: z.ZodString;
}, z.core.$strip>;
export declare const SessionItemSchema: z.ZodObject<{
    id: z.ZodString;
    platform: z.ZodEnum<{
        mobile: "mobile";
        web: "web";
    }>;
    deviceName: z.ZodNullable<z.ZodString>;
    ipAddress: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
    lastUsedAt: z.ZodString;
    current: z.ZodBoolean;
}, z.core.$strip>;
export declare const SessionsListResponseSchema: z.ZodArray<z.ZodObject<{
    id: z.ZodString;
    platform: z.ZodEnum<{
        mobile: "mobile";
        web: "web";
    }>;
    deviceName: z.ZodNullable<z.ZodString>;
    ipAddress: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
    lastUsedAt: z.ZodString;
    current: z.ZodBoolean;
}, z.core.$strip>>;
export declare const UserIdentifierDtoSchema: z.ZodObject<{
    id: z.ZodString;
    type: z.ZodEnum<{
        email: "email";
        phone: "phone";
        username: "username";
    }>;
    value: z.ZodString;
    isPrimary: z.ZodBoolean;
    verifiedAt: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export declare const UserIdentifierSchema: z.ZodObject<{
    id: z.ZodString;
    type: z.ZodEnum<{
        email: "email";
        phone: "phone";
        username: "username";
    }>;
    value: z.ZodString;
    isPrimary: z.ZodBoolean;
    verifiedAt: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export declare const MeResponseSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    avatarUrl: z.ZodNullable<z.ZodString>;
    platformRole: z.ZodEnum<{
        user: "user";
        admin: "admin";
        support: "support";
    }>;
    identifier: z.ZodString;
}, z.core.$strip>;
/** Body for PATCH /users/me. Only name is editable in 4a; future fields extend this. */
export declare const UpdateProfileBodySchema: z.ZodObject<{
    name: z.ZodString;
}, z.core.$strip>;
/** Response for PATCH /users/me: the updated profile (same shape as GET). */
export declare const UpdateProfileResponseSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    avatarUrl: z.ZodNullable<z.ZodString>;
    platformRole: z.ZodEnum<{
        user: "user";
        admin: "admin";
        support: "support";
    }>;
    identifier: z.ZodString;
}, z.core.$strip>;
/** Query params for GET /admin/users (AD-1). */
export declare const AdminUsersQuerySchema: z.ZodObject<{
    page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    pageSize: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    q: z.ZodOptional<z.ZodString>;
    status: z.ZodOptional<z.ZodEnum<{
        active: "active";
        suspended: "suspended";
    }>>;
    identifierType: z.ZodOptional<z.ZodEnum<{
        email: "email";
        phone: "phone";
        username: "username";
    }>>;
    createdFrom: z.ZodOptional<z.ZodString>;
    createdTo: z.ZodOptional<z.ZodString>;
    lastActiveFrom: z.ZodOptional<z.ZodString>;
    lastActiveTo: z.ZodOptional<z.ZodString>;
    sortBy: z.ZodDefault<z.ZodEnum<{
        name: "name";
        createdAt: "createdAt";
        lastSignInAt: "lastSignInAt";
    }>>;
    sortDir: z.ZodDefault<z.ZodEnum<{
        asc: "asc";
        desc: "desc";
    }>>;
}, z.core.$strip>;
export declare const AdminUserSummarySchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    status: z.ZodEnum<{
        active: "active";
        suspended: "suspended";
    }>;
    platformRole: z.ZodEnum<{
        user: "user";
        admin: "admin";
        support: "support";
    }>;
    avatarUrl: z.ZodNullable<z.ZodString>;
    primaryIdentifier: z.ZodNullable<z.ZodObject<{
        type: z.ZodEnum<{
            email: "email";
            phone: "phone";
            username: "username";
        }>;
        value: z.ZodString;
    }, z.core.$strip>>;
    lastSignInAt: z.ZodNullable<z.ZodString>;
    lastActiveAt: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
}, z.core.$strip>;
export declare const AdminUsersResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        name: z.ZodString;
        status: z.ZodEnum<{
            active: "active";
            suspended: "suspended";
        }>;
        platformRole: z.ZodEnum<{
            user: "user";
            admin: "admin";
            support: "support";
        }>;
        avatarUrl: z.ZodNullable<z.ZodString>;
        primaryIdentifier: z.ZodNullable<z.ZodObject<{
            type: z.ZodEnum<{
                email: "email";
                phone: "phone";
                username: "username";
            }>;
            value: z.ZodString;
        }, z.core.$strip>>;
        lastSignInAt: z.ZodNullable<z.ZodString>;
        lastActiveAt: z.ZodNullable<z.ZodString>;
        createdAt: z.ZodString;
    }, z.core.$strip>>;
    total: z.ZodNumber;
    page: z.ZodNumber;
    pageSize: z.ZodNumber;
}, z.core.$strip>;
/** Response for GET /admin/users/:id (AD-2). */
export declare const AdminUserDetailSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    status: z.ZodEnum<{
        active: "active";
        suspended: "suspended";
    }>;
    platformRole: z.ZodEnum<{
        user: "user";
        admin: "admin";
        support: "support";
    }>;
    avatarUrl: z.ZodNullable<z.ZodString>;
    suspendedAt: z.ZodNullable<z.ZodString>;
    suspendedReason: z.ZodNullable<z.ZodString>;
    lastSignInAt: z.ZodNullable<z.ZodString>;
    lastActiveAt: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
    identifiers: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        type: z.ZodEnum<{
            email: "email";
            phone: "phone";
            username: "username";
        }>;
        value: z.ZodString;
        isPrimary: z.ZodBoolean;
        verifiedAt: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>>;
    activeSessions: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        platform: z.ZodEnum<{
            mobile: "mobile";
            web: "web";
        }>;
        deviceName: z.ZodNullable<z.ZodString>;
        ipAddress: z.ZodNullable<z.ZodString>;
        lastUsedAt: z.ZodString;
        createdAt: z.ZodString;
    }, z.core.$strip>>;
    recentActivity: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        eventType: z.ZodString;
        outcome: z.ZodEnum<{
            success: "success";
            failure: "failure";
        }>;
        ipAddress: z.ZodNullable<z.ZodString>;
        userAgent: z.ZodNullable<z.ZodString>;
        metadata: z.ZodRecord<z.ZodString, z.ZodUnknown>;
        occurredAt: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
/** Body for POST /admin/users/:id/suspend (AD-3). */
export declare const AdminSuspendBodySchema: z.ZodObject<{
    reason: z.ZodString;
}, z.core.$strip>;
/** Query params for GET /admin/activity (AD-4). */
export declare const AdminActivityQuerySchema: z.ZodObject<{
    page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    pageSize: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    subjectUserId: z.ZodOptional<z.ZodString>;
    eventType: z.ZodOptional<z.ZodString>;
    outcome: z.ZodOptional<z.ZodEnum<{
        success: "success";
        failure: "failure";
    }>>;
    from: z.ZodOptional<z.ZodString>;
    to: z.ZodOptional<z.ZodString>;
    ipAddress: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const AdminActivityItemSchema: z.ZodObject<{
    id: z.ZodString;
    eventType: z.ZodString;
    outcome: z.ZodEnum<{
        success: "success";
        failure: "failure";
    }>;
    actorUserId: z.ZodNullable<z.ZodString>;
    subjectUserId: z.ZodNullable<z.ZodString>;
    sessionId: z.ZodNullable<z.ZodString>;
    ipAddress: z.ZodNullable<z.ZodString>;
    userAgent: z.ZodNullable<z.ZodString>;
    requestId: z.ZodNullable<z.ZodString>;
    metadata: z.ZodRecord<z.ZodString, z.ZodUnknown>;
    occurredAt: z.ZodString;
}, z.core.$strip>;
export declare const AdminActivityResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        eventType: z.ZodString;
        outcome: z.ZodEnum<{
            success: "success";
            failure: "failure";
        }>;
        actorUserId: z.ZodNullable<z.ZodString>;
        subjectUserId: z.ZodNullable<z.ZodString>;
        sessionId: z.ZodNullable<z.ZodString>;
        ipAddress: z.ZodNullable<z.ZodString>;
        userAgent: z.ZodNullable<z.ZodString>;
        requestId: z.ZodNullable<z.ZodString>;
        metadata: z.ZodRecord<z.ZodString, z.ZodUnknown>;
        occurredAt: z.ZodString;
    }, z.core.$strip>>;
    total: z.ZodNumber;
    page: z.ZodNumber;
    pageSize: z.ZodNumber;
}, z.core.$strip>;
/** Query params for GET /admin/metrics/overview (AD-5). */
export declare const AdminMetricsQuerySchema: z.ZodObject<{
    range: z.ZodDefault<z.ZodEnum<{
        "7d": "7d";
        "30d": "30d";
        "90d": "90d";
    }>>;
}, z.core.$strip>;
export declare const AdminMetricsResponseSchema: z.ZodObject<{
    range: z.ZodEnum<{
        "7d": "7d";
        "30d": "30d";
        "90d": "90d";
    }>;
    totalUsers: z.ZodNumber;
    newUsers: z.ZodNumber;
    activeUsers: z.ZodObject<{
        dau: z.ZodNumber;
        wau: z.ZodNumber;
        mau: z.ZodNumber;
    }, z.core.$strip>;
    suspendedUsers: z.ZodNumber;
    signIns: z.ZodObject<{
        success: z.ZodNumber;
        failure: z.ZodNumber;
    }, z.core.$strip>;
    signUpsPerDay: z.ZodArray<z.ZodObject<{
        date: z.ZodString;
        count: z.ZodNumber;
    }, z.core.$strip>>;
}, z.core.$strip>;
/**
 * Validates password byte length (bcrypt truncates at 72 bytes; we reject instead).
 * Returns null if valid, an error string if not.
 */
export declare function validatePasswordBytes(password: string): string | null;
//# sourceMappingURL=schemas.d.ts.map