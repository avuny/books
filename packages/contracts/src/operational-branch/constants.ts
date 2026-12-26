/** Operational branch module constants. Limits that back a database check carry the constraint name. */

/**
 * Branch type is a closed, DESCRIPTIVE list (owner decision OD-9, 2026-12-07 07:10 EET on #658):
 * `store`, `distribution_center`, `office`, `showroom`, `workshop`, `other`. The value never changes
 * authorization or accounting behaviour.
 */
export const OPERATIONAL_BRANCH_TYPES = [
  "store",
  "distribution_center",
  "office",
  "showroom",
  "workshop",
  "other",
] as const
export type OperationalBranchType = (typeof OPERATIONAL_BRANCH_TYPES)[number]

export const OPERATIONAL_BRANCH_STATUSES = ["ACTIVE", "INACTIVE"] as const
export type OperationalBranchStatus = (typeof OPERATIONAL_BRANCH_STATUSES)[number]
export const OPERATIONAL_BRANCH_STATUS_ACTIVE = "ACTIVE" satisfies OperationalBranchStatus
export const OPERATIONAL_BRANCH_STATUS_INACTIVE = "INACTIVE" satisfies OperationalBranchStatus

export const OPERATIONAL_BRANCH_CODE_MIN_LENGTH = 1 // ck_operational_branch_code_len
export const OPERATIONAL_BRANCH_CODE_MAX_LENGTH = 32 // ck_operational_branch_code_len
/** Codes are stored uppercase; the database also checks upper-case and no "/" (ck_operational_branch_code_fmt). */
export const OPERATIONAL_BRANCH_CODE_REGEX = /^[A-Z0-9][A-Z0-9._-]*$/
export const OPERATIONAL_BRANCH_NAME_MIN_LENGTH = 1 // ck_operational_branch_name_len
export const OPERATIONAL_BRANCH_NAME_MAX_LENGTH = 120 // ck_operational_branch_name_len
export const OPERATIONAL_BRANCH_ADDRESS_LINE_MAX_LENGTH = 200 // ck_operational_branch_address_len
export const OPERATIONAL_BRANCH_CITY_MAX_LENGTH = 100 // ck_operational_branch_address_len
export const OPERATIONAL_BRANCH_REGION_MAX_LENGTH = 100 // ck_operational_branch_address_len
export const OPERATIONAL_BRANCH_POSTAL_CODE_MAX_LENGTH = 20 // ck_operational_branch_address_len
export const OPERATIONAL_BRANCH_COUNTRY_CODE_LENGTH = 2 // ck_operational_branch_country_code (ISO 3166-1 alpha-2)
export const OPERATIONAL_BRANCH_CONTACT_NAME_MAX_LENGTH = 120 // ck_operational_branch_contact_len
export const OPERATIONAL_BRANCH_CONTACT_PHONE_MAX_LENGTH = 40 // ck_operational_branch_contact_len
export const OPERATIONAL_BRANCH_CONTACT_EMAIL_MAX_LENGTH = 200 // ck_operational_branch_contact_len

/** The one branch code the system owns: every organization gets it (B1-PLAN section 6). */
export const OPERATIONAL_BRANCH_MAIN_CODE = "MAIN"
/** Codes users cannot take because the system creates them. */
export const OPERATIONAL_BRANCH_RESERVED_CODES = [OPERATIONAL_BRANCH_MAIN_CODE] as const

export const OPERATIONAL_BRANCH_LIST_DEFAULT_PAGE_SIZE = 20
export const OPERATIONAL_BRANCH_LIST_MAX_PAGE_SIZE = 100
export const OPERATIONAL_BRANCH_OPTIONS_DEFAULT_LIMIT = 20
export const OPERATIONAL_BRANCH_OPTIONS_MAX_LIMIT = 50

/**
 * The deactivation checks registered in B1. Only the default-branch rule exists yet; B2 (warehouses)
 * and B7 (registers, shifts, documents) add theirs. The blocker response names the registered kinds,
 * so an empty blocker list is never read as "no dependencies" (B1-PLAN section 5.1).
 */
export const OPERATIONAL_BRANCH_BLOCKER_KINDS = ["default_branch"] as const
export type OperationalBranchBlockerKind = (typeof OPERATIONAL_BRANCH_BLOCKER_KINDS)[number]

/** Must match the events declared for the `operational_branch` module in the MODULES registry. */
export const OPERATIONAL_BRANCH_AUDIT_EVENTS = {
  CREATED: "operational_branch.created",
  UPDATED: "operational_branch.updated",
  DELETED: "operational_branch.deleted",
  DEACTIVATED: "operational_branch.deactivated",
  REACTIVATED: "operational_branch.reactivated",
  DEFAULT_CHANGED: "operational_branch.default_changed",
} as const
