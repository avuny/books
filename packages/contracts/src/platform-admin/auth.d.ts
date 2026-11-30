import { z } from "@avuny/zod";
/**
 * Platform admin auth contracts (A1-04, PLATFORM-ADMIN-SPEC 3.2).
 * Login only, no register: an admin exists only via the bootstrap CLI or an
 * accepted invite, and TOTP enrollment is mandatory before the first session.
 */
/** Session cookie: __Host- prefix, separate from every tenant cookie (spec 2.4). */
export declare const PLATFORM_AUTH_COOKIE_NAME = "__Host-platform_session";
/**
 * Path the session cookie is scoped to. The __Host- prefix (required hardening,
 * PLATFORM-ADMIN-SPEC 2.4) mandates Path=/ and no Domain attribute, so the path
 * cannot be narrowed further; the separate cookie name and SameSite=Strict carry
 * the isolation instead.
 */
export declare const PLATFORM_AUTH_COOKIE_PATH = "/";
/** Single-purpose signed tickets between the two login/enrollment steps. */
export declare const PLATFORM_TICKET_TTL_MINUTES = 10;
/** TOTP parameters (RFC 6238): SHA-1, 6 digits, 30s step, ±1 step tolerance. */
export declare const PLATFORM_TOTP_DIGITS = 6;
export declare const PLATFORM_TOTP_PERIOD_SECONDS = 30;
export declare const PLATFORM_TOTP_WINDOW_STEPS = 1;
/** Bytes of randomness in a new TOTP secret (160 bits, RFC 4226 recommendation). */
export declare const PLATFORM_TOTP_SECRET_BYTES = 20;
export declare const PlatformAuthErrorCode: {
    /**
     * The ONLY error the login and TOTP steps return for a bad email, password,
     * TOTP code, locked account or disabled account (spec 3.2: generic errors,
     * no account enumeration). The audit log keeps the real reason.
     */
    readonly INVALID_CREDENTIALS: "INVALID_CREDENTIALS";
    /** The pending login / enrollment ticket is malformed, expired or reused. */
    readonly INVALID_TICKET: "INVALID_TICKET";
    /** The invite token is unknown, expired, accepted or revoked. One code for all. */
    readonly INVALID_INVITE: "INVALID_INVITE";
    /** Password breaks the shared password rules (min length / 72-byte bcrypt cap). */
    readonly WEAK_PASSWORD: "WEAK_PASSWORD";
    /** No session cookie, or the session is expired, revoked or unknown. */
    readonly UNAUTHENTICATED: "UNAUTHENTICATED";
    /** DELETE /sessions/{id}: not one of the caller's own live sessions. */
    readonly SESSION_NOT_FOUND: "SESSION_NOT_FOUND";
};
export type PlatformAuthErrorCode = (typeof PlatformAuthErrorCode)[keyof typeof PlatformAuthErrorCode];
export declare const PlatformLoginSchema: z.ZodObject<{
    email: z.ZodString;
    password: z.ZodString;
}, z.core.$strip>;
export type PlatformLoginInput = z.infer<typeof PlatformLoginSchema>;
export declare const PlatformLoginResponseSchema: z.ZodObject<{
    pendingToken: z.ZodString;
    expiresAt: z.ZodString;
}, z.core.$strip>;
export type PlatformLoginResponse = z.infer<typeof PlatformLoginResponseSchema>;
export declare const PlatformLoginTotpSchema: z.ZodObject<{
    pendingToken: z.ZodString;
    code: z.ZodString;
}, z.core.$strip>;
export type PlatformLoginTotpInput = z.infer<typeof PlatformLoginTotpSchema>;
export declare const PlatformAdminDtoSchema: z.ZodObject<{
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
}, z.core.$strip>;
export type PlatformAdminDto = z.infer<typeof PlatformAdminDtoSchema>;
export declare const PlatformAuthSuccessSchema: z.ZodObject<{
    admin: z.ZodObject<{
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
    }, z.core.$strip>;
    sessionExpiresAt: z.ZodString;
}, z.core.$strip>;
export type PlatformAuthSuccess = z.infer<typeof PlatformAuthSuccessSchema>;
/**
 * GET /platform-auth/me response: the admin plus their effective permission
 * keys (union over their roles, spec 3.1). The admin web hides actions the
 * signed-in admin lacks (the server remains the authority, PA-R7).
 */
export declare const PlatformMeResponseSchema: z.ZodObject<{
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
    permissions: z.ZodArray<z.ZodString>;
}, z.core.$strip>;
export type PlatformMeResponse = z.infer<typeof PlatformMeResponseSchema>;
export declare const PlatformAcceptInviteSchema: z.ZodObject<{
    token: z.ZodString;
    name: z.ZodString;
    password: z.ZodString;
}, z.core.$strip>;
export type PlatformAcceptInviteInput = z.infer<typeof PlatformAcceptInviteSchema>;
export declare const PlatformAcceptInviteResponseSchema: z.ZodObject<{
    enrollmentTicket: z.ZodString;
    totpSecret: z.ZodString;
    otpauthUrl: z.ZodString;
    expiresAt: z.ZodString;
}, z.core.$strip>;
export type PlatformAcceptInviteResponse = z.infer<typeof PlatformAcceptInviteResponseSchema>;
export declare const PlatformEnrollTotpSchema: z.ZodObject<{
    enrollmentTicket: z.ZodString;
    code: z.ZodString;
}, z.core.$strip>;
export type PlatformEnrollTotpInput = z.infer<typeof PlatformEnrollTotpSchema>;
export declare const PlatformSessionDtoSchema: z.ZodObject<{
    id: z.ZodString;
    ipAddress: z.ZodNullable<z.ZodString>;
    userAgent: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
    expiresAt: z.ZodString;
    current: z.ZodBoolean;
}, z.core.$strip>;
export type PlatformSessionDto = z.infer<typeof PlatformSessionDtoSchema>;
//# sourceMappingURL=auth.d.ts.map