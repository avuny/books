export declare const OtpErrorCode: {
    readonly OTP_INVALID: "OTP_INVALID";
    readonly OTP_EXPIRED: "OTP_EXPIRED";
    readonly OTP_ATTEMPTS_EXCEEDED: "OTP_ATTEMPTS_EXCEEDED";
    readonly OTP_RESEND_TOO_SOON: "OTP_RESEND_TOO_SOON";
    readonly OTP_RATE_LIMITED: "OTP_RATE_LIMITED";
    readonly OTP_DELIVERY_FAILED: "OTP_DELIVERY_FAILED";
    readonly VERIFICATION_TOKEN_INVALID: "VERIFICATION_TOKEN_INVALID";
};
export type OtpErrorCode = (typeof OtpErrorCode)[keyof typeof OtpErrorCode];
export declare const AuthErrorCode: {
    readonly INVALID_CREDENTIALS: "INVALID_CREDENTIALS";
    readonly ACCOUNT_SUSPENDED: "ACCOUNT_SUSPENDED";
    readonly TOO_MANY_ATTEMPTS: "TOO_MANY_ATTEMPTS";
    readonly REFRESH_TOKEN_INVALID: "REFRESH_TOKEN_INVALID";
    readonly REFRESH_TOKEN_REUSED: "REFRESH_TOKEN_REUSED";
    readonly SESSION_NOT_FOUND: "SESSION_NOT_FOUND";
    readonly WEAK_PASSWORD: "WEAK_PASSWORD";
    readonly INVALID_CURRENT_PASSWORD: "INVALID_CURRENT_PASSWORD";
    readonly INVALID_IDENTIFIER_TYPE: "INVALID_IDENTIFIER_TYPE";
};
export type AuthErrorCode = (typeof AuthErrorCode)[keyof typeof AuthErrorCode];
export declare const UsersErrorCode: {
    readonly IDENTIFIER_ALREADY_EXISTS: "IDENTIFIER_ALREADY_EXISTS";
    readonly IDENTIFIER_LIMIT_REACHED: "IDENTIFIER_LIMIT_REACHED";
    readonly IDENTIFIER_NOT_FOUND: "IDENTIFIER_NOT_FOUND";
    readonly IDENTIFIER_TYPE_MISMATCH: "IDENTIFIER_TYPE_MISMATCH";
    readonly CANNOT_DELETE_PRIMARY_IDENTIFIER: "CANNOT_DELETE_PRIMARY_IDENTIFIER";
    readonly CANNOT_DELETE_LAST_RECOVERY_IDENTIFIER: "CANNOT_DELETE_LAST_RECOVERY_IDENTIFIER";
    readonly AVATAR_TOO_LARGE: "AVATAR_TOO_LARGE";
    readonly AVATAR_INVALID_TYPE: "AVATAR_INVALID_TYPE";
};
export type UsersErrorCode = (typeof UsersErrorCode)[keyof typeof UsersErrorCode];
export declare const AdminErrorCode: {
    readonly CANNOT_SUSPEND_SELF: "CANNOT_SUSPEND_SELF";
    readonly CANNOT_SUSPEND_ADMIN: "CANNOT_SUSPEND_ADMIN";
    readonly USER_ALREADY_SUSPENDED: "USER_ALREADY_SUSPENDED";
    readonly USER_NOT_SUSPENDED: "USER_NOT_SUSPENDED";
    readonly USER_NOT_FOUND: "USER_NOT_FOUND";
};
export type AdminErrorCode = (typeof AdminErrorCode)[keyof typeof AdminErrorCode];
//# sourceMappingURL=errors.d.ts.map