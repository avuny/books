export const ORG_MEMBER_TYPES = ["owner", "managed", "portal"] as const

export const ORG_USERNAME_MIN_LENGTH = 3
export const ORG_USERNAME_MAX_LENGTH = 31
/** Keep in sync with USERNAME_PATTERN in packages/db/src/schema/_helpers.ts */
export const ORG_USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]{2,30}$/

export const ORG_USER_SEARCH_MAX_LENGTH = 64
export const ORG_USER_DEFAULT_PAGE_SIZE = 20
export const ORG_USER_MAX_PAGE_SIZE = 100

/* ---------- POS PIN credential policy ---------- */

export const POS_PIN_MIN_LENGTH = 4
export const POS_PIN_MAX_LENGTH = 8
export const POS_PIN_PATTERN = /^\d{4,8}$/

/** PBKDF2-SHA256 parameters (docs/memory/decisions.md).
 * 100,000 is the Cloudflare Workers `deriveBits` cap — above it the runtime
 * throws NotSupportedError (#2143, same cap as tenant password hashing in
 * #1641) — so this is the platform maximum, not a chosen weakening. The
 * iteration count is stored per credential; a stored count above the cap
 * can never verify on the Worker and must be reset and re-enrolled. */
export const POS_PIN_PBKDF2_ITERATIONS = 100_000
export const POS_PIN_SALT_BYTES = 16
export const POS_PIN_HASH_BYTES = 32
export const POS_PIN_PEPPER_MIN_BYTES = 32

/** Durable lockout & org-level throttling (docs/memory/decisions.md). */
export const POS_PIN_MAX_FAILED_ATTEMPTS = 5
export const POS_PIN_LOCKOUT_MINUTES = 15
export const POS_PIN_ORG_THROTTLE_MAX_FAILURES = 50
export const POS_PIN_ORG_THROTTLE_WINDOW_MINUTES = 15

export const POS_PIN_STATUSES = [
  "not_enrolled",
  "active",
  "reset_required",
  "revoked",
] as const
export type PosPinStatus = (typeof POS_PIN_STATUSES)[number]

/**
 * Audit event names for this module.
 * TODO: merge into AUDIT_EVENT_TYPES if you keep one central registry.
 */
export const ORG_USER_AUDIT_EVENTS = {
  JOINED: "organization_user.joined",
  USERNAME_CHANGED: "organization_user.username_changed",
  DEACTIVATED: "organization_user.deactivated",
  REACTIVATED: "organization_user.reactivated",
  REMOVED: "organization_user.removed",
  OWNERSHIP_TRANSFERRED: "organization.ownership_transferred",
  POS_PIN_ELIGIBILITY_CHANGED: "organization_user.pos_pin_eligibility_changed",
  POS_PIN_ENROLLED: "organization_user.pos_pin_enrolled",
  POS_PIN_CHANGED: "organization_user.pos_pin_changed",
  POS_PIN_RESET: "organization_user.pos_pin_reset",
  POS_PIN_REVOKED: "organization_user.pos_pin_revoked",
  POS_PIN_VERIFICATION_FAILED: "organization_user.pos_pin_verification_failed",
  POS_PIN_LOCKED: "organization_user.pos_pin_locked",
} as const
