import { sql } from "drizzle-orm"
import {
  check,
  foreignKey,
  integer,
  pgEnum,
  pgTable,
  text,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import { POS_PIN_STATUSES } from "@avuny/contracts/organization-user"
import { pk, timestamps, timestamptz } from "../_helpers.js"
import { users } from "../user/users.js"
import { organizationUsers, organizations, orgRef } from "./organizations.js"

export const posPinStatusEnum = pgEnum("pos_pin_status", POS_PIN_STATUSES)
export type PosPinStatusEnum = (typeof posPinStatusEnum.enumValues)[number]

/**
 * ORGANIZATION_USER_POS_CREDENTIALS: one-per-membership POS PIN credential record.
 *
 * Flow:
 *  - Eligible managed/owner memberships enroll a PIN through an authenticated session.
 *  - Pin verification uses PBKDF2-SHA256 + per-credential 16-byte salt + server pepper.
 *  - Admin reset clears the hash and sets status to `reset_required` (requiring fresh enrollment).
 *  - Admin revoke clears the hash, clears eligibility, and sets status to `revoked`.
 *  - Lockout: 5 failed attempts in a rolling 15-minute window locks the membership for 15 minutes.
 *
 * Integrity:
 *  - Composite FK `(org_id, org_user_id) -> organization_users(org_id, id)` guarantees same-org
 *    membership ownership; `ux_org_user_pos_cred_member` enforces 1:1 per membership.
 *  - `ck_org_user_pos_cred_active_has_hash` prevents an `active` row without hash+salt.
 *
 * Not expressible here:
 *  - Server-side pepper mixing, constant-time comparison, and eligibility/active-status checks
 *    enforced in the service layer.
 */
export const organizationUserPosCredentials = pgTable(
  "organization_user_pos_credentials",
  {
    id: pk(),
    orgId: orgRef("restrict"),
    orgUserId: uuid("org_user_id").notNull(),
    status: posPinStatusEnum("status").notNull().default("not_enrolled"),
    pinHash: text("pin_hash"),
    pinSalt: text("pin_salt"),
    pinIterations: integer("pin_iterations"),
    /**
     * Which `POS_PIN_PEPPER` secret produced `pin_hash`. A rotated pepper cannot verify an older
     * hash, so the version is stored with the hash and compared before verification instead of
     * reporting the PIN as wrong forever (#708 review ask).
     */
    pinPepperVersion: integer("pin_pepper_version"),
    enrolledAt: timestamptz("enrolled_at"),
    pinUpdatedAt: timestamptz("pin_updated_at"),
    resetAt: timestamptz("reset_at"),
    resetByUserId: uuid("reset_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    revokedAt: timestamptz("revoked_at"),
    revokedByUserId: uuid("revoked_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    lastVerifiedAt: timestamptz("last_verified_at"),
    failedAttempts: integer("failed_attempts").notNull().default(0),
    failureWindowStartedAt: timestamptz("failure_window_started_at"),
    lockedUntil: timestamptz("locked_until"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("ux_org_user_pos_cred_member").on(t.orgUserId),
    unique("uq_org_user_pos_cred_org_member").on(t.orgId, t.orgUserId),
    foreignKey({
      name: "fk_org_user_pos_cred_member",
      columns: [t.orgId, t.orgUserId],
      foreignColumns: [organizationUsers.orgId, organizationUsers.id],
    }).onDelete("restrict"),
    check(
      "ck_org_user_pos_cred_active_has_hash",
      sql`(${t.status} <> 'active') or (${t.pinHash} is not null and ${t.pinSalt} is not null and ${t.pinIterations} is not null and ${t.pinIterations} > 0 and ${t.pinPepperVersion} is not null)`
    ),
    check(
      "ck_org_user_pos_cred_failed_attempts_non_negative",
      sql`${t.failedAttempts} >= 0`
    ),
  ]
)

export type OrganizationUserPosCredential =
  typeof organizationUserPosCredentials.$inferSelect
export type NewOrganizationUserPosCredential =
  typeof organizationUserPosCredentials.$inferInsert

/**
 * ORGANIZATION_POS_PIN_THROTTLES: durable per-organization rolling 15-minute failure counter.
 *
 * Flow:
 *  - Atomically incremented in the same transaction as any failed PIN verification attempt.
 *  - Throttles the organization (50 failures / 15m) without permanently locking it.
 *
 * Integrity:
 *  - One row per organization (`org_id` PK with cascade delete).
 *
 * Not expressible here:
 *  - Rolling 15-minute window reset semantics handled atomically in SQL/service transaction.
 */
export const organizationPosPinThrottles = pgTable(
  "organization_pos_pin_throttles",
  {
    orgId: uuid("org_id")
      .primaryKey()
      .references(() => organizations.id, { onDelete: "cascade" }),
    failedAttempts: integer("failed_attempts").notNull().default(0),
    windowStartedAt: timestamptz("window_started_at"),
    ...timestamps(),
  },
  (t) => [
    check(
      "ck_org_pos_pin_throttle_non_negative",
      sql`${t.failedAttempts} >= 0`
    ),
  ]
)

export type OrganizationPosPinThrottle =
  typeof organizationPosPinThrottles.$inferSelect
export type NewOrganizationPosPinThrottle =
  typeof organizationPosPinThrottles.$inferInsert
