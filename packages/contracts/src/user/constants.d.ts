/**
 * Shared constants validated on both client and server.
 * These are not env vars: only the API can read env, so values that clients also validate must be
 * constants here (§7 of the user module spec).
 */
/** Minimum password length in Unicode characters. */
export declare const PASSWORD_MIN_LENGTH: 8;
/**
 * Maximum password length in UTF-8 bytes.
 * bcrypt silently truncates at 72 bytes; we reject anything longer instead (D6).
 */
export declare const PASSWORD_MAX_BYTES: 72;
/** Maximum number of sign-in identifiers per user (email, phone, username combined). */
export declare const MAX_IDENTIFIERS_PER_USER: 4;
/** Minimum username length in characters (self-chosen; managed usernames are longer). */
export declare const USERNAME_MIN_LENGTH: 3;
/** Maximum username length for self-chosen usernames. Managed ones (name@orgslug) are longer. */
export declare const USERNAME_MAX_LENGTH: 32;
/** Minimum user display name length in characters. */
export declare const NAME_MIN_LENGTH: 1;
/** Maximum user display name length in characters. */
export declare const NAME_MAX_LENGTH: 100;
/** Length of the one-time code in digits. */
export declare const OTP_CODE_LENGTH: 6;
/**
 * Closed list of <area>.<action> event types. The column is text (not a pg enum) so the list can
 * grow without a migration, but every event type must be registered here.
 */
export declare const AUDIT_EVENT_TYPES: {
    readonly AUTH_SIGN_UP: "auth.sign_up";
    readonly AUTH_SIGN_IN: "auth.sign_in";
    readonly AUTH_SIGN_OUT: "auth.sign_out";
    readonly AUTH_REFRESH_REUSE_DETECTED: "auth.refresh_reuse_detected";
    readonly AUTH_PASSWORD_CHANGED: "auth.password_changed";
    readonly AUTH_PASSWORD_RESET_REQUESTED: "auth.password_reset_requested";
    readonly AUTH_PASSWORD_RESET_COMPLETED: "auth.password_reset_completed";
    readonly SESSION_REVOKED: "session.revoked";
    readonly USER_NAME_CHANGED: "user.name_changed";
    readonly USER_AVATAR_CHANGED: "user.avatar_changed";
    readonly USER_AVATAR_REMOVED: "user.avatar_removed";
    readonly IDENTIFIER_ADDED: "identifier.added";
    readonly IDENTIFIER_UPDATED: "identifier.updated";
    readonly IDENTIFIER_REMOVED: "identifier.removed";
    readonly IDENTIFIER_PRIMARY_CHANGED: "identifier.primary_changed";
    readonly OTP_SENT: "otp.sent";
    readonly OTP_VERIFY_FAILED: "otp.verify_failed";
    readonly ADMIN_USER_VIEWED: "admin.user_viewed";
    readonly ADMIN_USER_SUSPENDED: "admin.user_suspended";
    readonly ADMIN_USER_REACTIVATED: "admin.user_reactivated";
    readonly ADMIN_SESSIONS_REVOKED: "admin.sessions_revoked";
    readonly ORGANIZATION_CREATED: "ORGANIZATION_CREATED";
    readonly ORGANIZATION_UPDATED: "ORGANIZATION_UPDATED";
    readonly ORGANIZATION_DELETED: "ORGANIZATION_DELETED";
};
export type AuditEventType = (typeof AUDIT_EVENT_TYPES)[keyof typeof AUDIT_EVENT_TYPES];
//# sourceMappingURL=constants.d.ts.map