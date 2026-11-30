export declare const PLATFORM_ADMIN_STATUSES: readonly ["invited", "active", "disabled"];
export type PlatformAdminStatus = (typeof PLATFORM_ADMIN_STATUSES)[number];
/** Login and session rules (PLATFORM-ADMIN-SPEC 3.2). */
export declare const PLATFORM_LOGIN_MAX_FAILED_ATTEMPTS = 5;
export declare const PLATFORM_LOGIN_LOCK_MINUTES = 15;
export declare const PLATFORM_SESSION_IDLE_TTL_HOURS = 8;
export declare const PLATFORM_SESSION_ABSOLUTE_TTL_DAYS = 7;
export declare const PLATFORM_INVITE_TTL_HOURS = 24;
/** Bytes of randomness in invite and session tokens before hashing. */
export declare const PLATFORM_TOKEN_BYTES = 32;
/** Audit actions written to platform_audit_events (PA-R6). Column format: ^[a-z][a-z0-9_.]*$ */
export declare const PLATFORM_AUDIT_ACTIONS: {
    readonly ADMIN_INVITED: "invited";
    readonly ADMIN_INVITE_ACCEPTED: "invite_accepted";
    readonly ADMIN_UPDATED: "updated";
    readonly ADMIN_DISABLED: "disabled";
    readonly ADMIN_LOGIN: "login";
    readonly ADMIN_LOGIN_FAILED: "login_failed";
    readonly ADMIN_LOGOUT: "logout";
    readonly ADMIN_SESSION_REVOKED: "session_revoked";
    readonly ROLE_CREATED: "created";
    readonly ROLE_UPDATED: "updated";
    readonly ROLE_DELETED: "deleted";
    readonly ROLES_SEEDED: "seeded";
    readonly BOOTSTRAP_INVITE_CREATED: "bootstrap";
    readonly PLAN_DRAFT_UPDATED: "draft_updated";
    readonly PLAN_PUBLISHED: "published";
    readonly PLAN_ROLLED_BACK: "rolled_back";
    readonly SIDEBAR_OVERRIDE_SET: "set";
    readonly SIDEBAR_OVERRIDE_REMOVED: "removed";
    readonly SEED_CHANGE_CREATED: "created";
    readonly SEED_CHANGE_EXPORTED: "exported";
    readonly SEED_CHANGE_CLOSED: "closed";
    readonly ORG_PLAN_ASSIGNED: "org_plan_assigned";
    readonly ORG_TRIAL_EXTENDED: "org_trial_extended";
    readonly ORG_OVERRIDE_SET: "org_override_set";
    readonly ORG_OVERRIDE_REMOVED: "org_override_removed";
    readonly USER_DISABLED: "user_disabled";
    readonly USER_ENABLED: "user_enabled";
    readonly USER_SESSIONS_REVOKED: "user_sessions_revoked";
    readonly PAYMENT_PROVIDER_CREATED: "payment_provider_created";
    readonly PAYMENT_PROVIDER_UPDATED: "payment_provider_updated";
    readonly SUBSCRIPTION_CANCELED: "subscription_canceled";
    readonly SUBSCRIPTION_RESUMED: "subscription_resumed";
    readonly SUBSCRIPTION_CHANGED: "subscription_changed";
    readonly TEMPLATE_SAVED: "template_saved";
    readonly TEMPLATE_TEST_SENT: "template_test_sent";
    readonly JOB_UPDATED: "job_updated";
    readonly JOB_RUN_NOW: "job_run_now";
    readonly PAYMENT_CONFIRMED: "payment_confirmed";
    readonly PAYMENT_REJECTED: "payment_rejected";
    readonly BANK_DETAILS_UPDATED: "bank_details_updated";
};
//# sourceMappingURL=constants.d.ts.map