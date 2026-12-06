export const PLATFORM_ADMIN_STATUSES = [
  "invited",
  "active",
  "disabled",
] as const
export type PlatformAdminStatus = (typeof PLATFORM_ADMIN_STATUSES)[number]

/** Login and session rules (PLATFORM-ADMIN-SPEC 3.2). */
export const PLATFORM_LOGIN_MAX_FAILED_ATTEMPTS = 5
export const PLATFORM_LOGIN_LOCK_MINUTES = 15
export const PLATFORM_SESSION_IDLE_TTL_HOURS = 8
export const PLATFORM_SESSION_ABSOLUTE_TTL_DAYS = 7
export const PLATFORM_INVITE_TTL_HOURS = 24
/** Bytes of randomness in invite and session tokens before hashing. */
export const PLATFORM_TOKEN_BYTES = 32

/** Audit actions written to platform_audit_events (PA-R6). Column format: ^[a-z][a-z0-9_.]*$ */
export const PLATFORM_AUDIT_ACTIONS = {
  ADMIN_INVITED: "invited",
  ADMIN_INVITE_ACCEPTED: "invite_accepted",
  ADMIN_UPDATED: "updated",
  ADMIN_DISABLED: "disabled",
  ADMIN_AUTHENTICATOR_RESET: "authenticator_reset",
  ADMIN_LOGIN: "login",
  ADMIN_LOGIN_FAILED: "login_failed",
  ADMIN_LOGOUT: "logout",
  ADMIN_SESSION_REVOKED: "session_revoked",
  ROLE_CREATED: "created",
  ROLE_UPDATED: "updated",
  ROLE_DELETED: "deleted",
  ROLES_SEEDED: "seeded",
  BOOTSTRAP_INVITE_CREATED: "bootstrap",
  PLAN_DRAFT_UPDATED: "draft_updated",
  PLAN_PUBLISHED: "published",
  CATALOG_MODULE_UPDATED: "catalog_module_updated",
  PLAN_ROLLED_BACK: "rolled_back",
  SIDEBAR_OVERRIDE_SET: "set",
  SIDEBAR_OVERRIDE_REMOVED: "removed",
  MODULE_OVERRIDE_SET: "module_override_set",
  MODULE_OVERRIDE_REMOVED: "module_override_removed",
  SEED_CHANGE_CREATED: "created",
  SEED_CHANGE_EXPORTED: "exported",
  SEED_CHANGE_CLOSED: "closed",
  ORG_PLAN_ASSIGNED: "org_plan_assigned",
  ORG_TRIAL_EXTENDED: "org_trial_extended",
  ORG_OVERRIDE_SET: "org_override_set",
  ORG_OVERRIDE_REMOVED: "org_override_removed",
  ORG_SUSPENDED: "org_suspended",
  ORG_UNSUSPENDED: "org_unsuspended",
  USER_DISABLED: "user_disabled",
  USER_ENABLED: "user_enabled",
  USER_SESSIONS_REVOKED: "user_sessions_revoked",
  PAYMENT_PROVIDER_CREATED: "payment_provider_created",
  PAYMENT_PROVIDER_UPDATED: "payment_provider_updated",
  SUBSCRIPTION_CANCELED: "subscription_canceled",
  SUBSCRIPTION_RESUMED: "subscription_resumed",
  SUBSCRIPTION_CHANGED: "subscription_changed",
  TEMPLATE_SAVED: "template_saved",
  TEMPLATE_TEST_SENT: "template_test_sent",
  JOB_UPDATED: "job_updated",
  JOB_RUN_NOW: "job_run_now",
  PAYMENT_CONFIRMED: "payment_confirmed",
  PAYMENT_REJECTED: "payment_rejected",
  PAYMENT_REFUNDED: "payment_refunded",
  INVOICE_VOIDED: "invoice_voided",
  PROVIDER_EVENT_REPLAYED: "provider_event_replayed",
  BANK_DETAILS_UPDATED: "bank_details_updated",
  BA_APPLICATION_CREATED: "ba_application_created",
  BA_APPLICATION_UPDATED: "ba_application_updated",
  BA_APPLICATION_CLONED: "ba_application_cloned",
  BA_APPLICATION_ARCHIVED: "ba_application_archived",
  BA_APPLICATION_RETIRED: "ba_application_retired",
  BA_DRAFT_UPDATED: "ba_draft_updated",
  BA_VERSION_PUBLISHED: "ba_version_published",
  BA_VERSION_RETIRED: "ba_version_retired",
  BA_ASSIGNMENT_SET: "ba_assignment_set",
  BA_ASSIGNMENT_REMOVED: "ba_assignment_removed",
  BA_ASSIGNMENT_PRIMARY_CHANGED: "ba_assignment_primary_changed",
  BA_ASSIGNMENT_MIGRATED: "ba_assignment_migrated",
  BA_ASSIGNMENT_BACKFILLED: "ba_assignment_backfilled",
  BA_ASSIGNMENT_BACKFILL_ROLLED_BACK: "ba_assignment_backfill_rolled_back",
  BA_ASSIGNMENT_ROLLED_BACK: "ba_assignment_rolled_back",
  LEGAL_DETAILS_UPDATED: "legal_details_updated",
} as const
