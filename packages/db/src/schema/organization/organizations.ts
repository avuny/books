import { sql } from "drizzle-orm"
import {
  boolean,
  char,
  check,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  unique,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core"
import { isUsername, pk, softDelete, timestamps, timestamptz } from "../_helpers.js"
import { users } from "../user/users.js"
import { roles } from "../access-control/role.js"
import { countries, currencies, timezones, states } from "./geo.js"
import { appTypes } from "../platform/app-types.js"


/* ---------- enums (owned by this file) ---------- */

/** How a user relates to an organization (stored on organization_users). */
export const orgMemberTypeEnum = pgEnum("org_member_type", [
  "owner",
  "managed",
  "portal",
])
export const orgStatusEnum = pgEnum("org_status", [
  "active",
  "suspended",
  "closed",
])
export const invitationStatusEnum = pgEnum("invitation_status", [
  "pending",
  "accepted",
  "declined",
  "revoked",
  "expired",
])

export type OrgMemberType = (typeof orgMemberTypeEnum.enumValues)[number]
export type OrgStatus = (typeof orgStatusEnum.enumValues)[number]
export type InvitationStatus = (typeof invitationStatusEnum.enumValues)[number]

/**
 * ORGANIZATIONS: the tenant. Every business row (subscriptions, invoices, payments,
 * roles, ...) hangs off an organization through `org_id`.
 *
 * Real-world flow:
 *  1. Sign-up does NOT create an organization. After signing in, a user with no
 *     memberships lands on the dashboard onboarding step "Create organization". A user
 *     who already has memberships (owner / managed / portal) sees the organization
 *     switcher plus a "Create new organization" button. Both call `createOrganizationForUser`
 *     (./onboarding.ts), which in ONE transaction creates the organization, the
 *     `organization_users` row with type 'owner', and the billing account.
 *     A user may own any number of organizations (cap it per user in the service if needed).
 *  2. `code` is the public org code AND the subdomain label ("acme" -> acme.yourapp.com).
 *     Lowercase, immutable, a valid DNS label (3-31 chars, no leading/trailing hyphen,
 *     no "--" which also blocks punycode "xn--"). Reserved codes (www, api, app, admin,
 *     ...) are rejected in the service layer. Stays reserved after soft delete.
 *  3. `status`: 'suspended' makes the app read-only or blocks sign-in; 'closed' is the end
 *     state. Rows are never hard-deleted (financial history). Use `deleted_at`.
 *  4. `default_currency` seeds the billing account currency; `timezone` drives billing dates.
 *  5. `country_code`, `state_id`, `default_currency` and `timezone` reference the geo
 *     tables (./geo.ts). Names are never copied here; join to get them in the user's locale.
 *
 * Sign-in on a subdomain: the subdomain resolves the organization, the form asks for
 * username + password. On the root domain users sign in with a global identifier and then
 * pick an organization in the switcher.
 */
export const organizations = pgTable(
  "organizations",
  {
    id: pk(),
    code: text("code").notNull(), // org code = subdomain, lowercase, immutable (trigger)
    name: text("name").notNull(),
    status: orgStatusEnum("status").notNull().default("active"),
    countryCode: char("country_code", { length: 2 }).references(
      () => countries.code
    ), // make NOT NULL if billing/tax needs it
    stateId: uuid("state_id"), // optional; must belong to countryCode (composite FK below)
    defaultCurrency: char("default_currency", { length: 3 })
      .notNull()
      .references(() => currencies.code),
    timezone: text("timezone")
      .notNull()
      .default("UTC")
      .references(() => timezones.name),
    // One trial per organization (R21): set when the first trial starts.
    trialUsedAt: timestamptz("trial_used_at"),
    // Grace period after a downgrade leaves the organization over a limit (SPEC 3.2).
    limitsGraceUntil: timestamptz("limits_grace_until"),
    /**
     * The organisation's app type (#1772): ERP, GYM, Dental. Nullable because the type is
     * added above tenants that are not classified yet - null means "not classified",
     * never "no type". It constrains which applications the admin may assign; it grants
     * nothing, and it changes no entitlement.
     */
    appTypeId: uuid("app_type_id").references(() => appTypes.id, {
      onDelete: "restrict",
    }),
    ...timestamps(),
    ...softDelete(), // soft delete; code stays reserved
  },
  (t) => [
    uniqueIndex("ux_org_code").on(t.code),
    index("ix_org_app_type").on(t.appTypeId),
    check(
      "ck_org_code_format",
      sql`${t.code} ~ '^[a-z0-9][a-z0-9-]{1,29}[a-z0-9]$'`
    ),
    check("ck_org_code_no_double_hyphen", sql`position('--' in ${t.code}) = 0`),
    foreignKey({
      name: "fk_org_state",
      columns: [t.countryCode, t.stateId],
      foreignColumns: [states.countryCode, states.id],
    }), // the state must belong to the chosen country
    check(
      "ck_org_state_needs_country",
      sql`${t.stateId} is null or ${t.countryCode} is not null`
    ),
  ]
)

/** FK helper: `org_id` -> organizations.id. RESTRICT because financial rows are never hard-deleted. */
export const orgRef = (onDelete: "restrict" | "cascade" = "restrict") =>
  uuid("org_id")
    .notNull()
    .references((): AnyPgColumn => organizations.id, { onDelete })

/**
 * ORGANIZATION_USERS: membership = "this user belongs to this organization as X".
 * Only real, accepted members live here. Pending / declined / revoked people live in
 * `organization_invitations`. One user can have many rows (one per organization): this
 * table IS the data behind the organization switcher.
 *
 * Types:
 *  - owner:   created together with the organization, exactly one per organization.
 *             Implicit full access, owns billing. Ownership transfer = update this row's
 *             type in a transaction (strict, audited process).
 *  - managed: staff, invited or created directly by the org. Can do only what their roles
 *             allow (`organization_user_roles`). Counts toward `managedUsers`.
 *  - portal:  external customer/supplier with limited self-service access. Has no roles.
 *             Counts toward `portalUsers`.
 *
 * `username` is the per-organization sign-in handle. It cannot contain ':' or '@'.
 * `last_accessed_at` orders the switcher (most recent first) and picks the default org
 * after sign-in; update it when the user opens an organization (`touchMembership`).
 *
 * Offboarding: set `is_active = false` (history stays intact), never delete.
 */
export const organizationUsers = pgTable(
  "organization_users",
  {
    id: pk(),
    orgId: orgRef(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    type: orgMemberTypeEnum("type").notNull(), // immutable (trigger); use ownership transfer flow
    username: text("username").notNull(), // lowercase sign-in handle, unique inside the org
    isActive: boolean("is_active").notNull().default(true),
    isPosPinEligible: boolean("is_pos_pin_eligible").notNull().default(false),
    /** Set when the membership ends (#1629). The row is never deleted: documents, audit rows
     * and role history keep pointing at it. Access stops through `is_active = false`. */
    removedAt: timestamptz("removed_at"),
    /** organization_users.id of whoever removed them; null for a system action. */
    removedBy: uuid("removed_by").references(
      (): AnyPgColumn => organizationUsers.id,
      { onDelete: "set null" }
    ),
    lastAccessedAt: timestamptz("last_accessed_at"), // switcher ordering / default org
    ...timestamps(),
  },
  (t) => [
    // One LIVE membership per person per org, and one live username. Both are partial on
    // `removed_at is null` so a removed member's row can stay as history while the same
    // person is invited back later (#1629).
    uniqueIndex("ux_org_user_member")
      .on(t.orgId, t.userId)
      .where(sql`${t.removedAt} is null`),
    uniqueIndex("ux_org_user_username")
      .on(t.orgId, t.username)
      .where(sql`${t.removedAt} is null`),
    uniqueIndex("ux_org_one_owner")
      .on(t.orgId)
      .where(sql`${t.type} = 'owner'`),
    unique("uq_org_users_org_id").on(t.orgId, t.id), // target of composite FKs (same-org guarantee)
    // "which organizations am I in?" most recent first (switcher)
    index("ix_org_user_user_recent").on(t.userId, t.lastAccessedAt.desc()),
    check("ck_org_user_username_format", isUsername(t.username)),
    check(
      "ck_org_user_portal_not_pin_eligible",
      sql`not (${t.type} = 'portal' and ${t.isPosPinEligible})`
    ),
  ]
)

/**
 * ORGANIZATION_INVITATIONS: an offer to join an organization as 'managed' or 'portal'.
 * Owners are never invited. History is kept (declined / revoked / expired rows stay), so
 * the same person can be invited again later.
 *
 * Real-world flow:
 *  - Invite: a member with permission picks type + a target (email, phone for WhatsApp on
 *    paid plans, or an existing user). If the email/phone matches a VERIFIED existing
 *    user, set `invitee_user_id` and notify in-app plus email; the invite then shows in
 *    that user's dashboard. Otherwise send a link with a one-time token (only
 *    `token_hash` is stored).
 *  - Accept (ONE transaction): create or reuse the user, re-check username uniqueness in
 *    the org, insert `organization_users`, set status 'accepted' + `accepted_org_user_id`
 *    + `responded_at`. The org then appears in the user's switcher.
 *  - Sign-up auto-link: when someone verifies an email/phone, attach pending invitations
 *    that match it. Never match unverified contact details.
 *  - Resend bumps `send_count` / `last_sent_at`. Revoke/decline set `responded_at`.
 *  - A pending invite past `expires_at` must be flipped to 'expired' (job, or when
 *    re-inviting) because the partial unique indexes only look at status = 'pending'.
 */
export const organizationInvitations = pgTable(
  "organization_invitations",
  {
    id: pk(),
    orgId: orgRef(),
    identifier: text("identifier").notNull(), // email (extensible to phone/username later)
    roleId: uuid("role_id").references(() => roles.id, { onDelete: "set null" }), // which role the invited user gets
    // Fingerprint of the role's permission statements at the moment this invitation was created (#706).
    // It exists so acceptance can tell whether the role still means what it meant when it was granted:
    // the inviter's authority is judged at creation and honored at acceptance, but a role whose statements
    // changed in between is withheld and recorded instead of applied. Written once, at creation; never
    // rewritten by a resend or anything else. NULL means the row predates the column, and NULL is treated as
    // "no verdict available" - the role is applied, because absence of data is not a positive mismatch.
    roleFingerprint: text("role_fingerprint"),
    inviteeUserId: uuid("invitee_user_id").references(() => users.id, {
      onDelete: "restrict",
    }),
    tokenHash: text("token_hash").notNull(), // hash of the one-time token, never the token
    status: invitationStatusEnum("status").notNull().default("pending"),
    invitedBy: uuid("invited_by").notNull(), // organization_users.id (same org, composite FK)
    expiresAt: timestamptz("expires_at").notNull(),
    respondedAt: timestamptz("responded_at"), // accepted / declined / revoked
    acceptedOrgUserId: uuid("accepted_org_user_id"), // the membership this invite produced
    sendCount: integer("send_count").notNull().default(1),
    lastSentAt: timestamptz("last_sent_at")
      .notNull()
      .default(sql`now()`),
    ...timestamps(),
  },
  (t) => [
    foreignKey({
      name: "fk_org_invitation_inviter",
      columns: [t.orgId, t.invitedBy],
      foreignColumns: [organizationUsers.orgId, organizationUsers.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_org_invitation_accepted_member",
      columns: [t.orgId, t.acceptedOrgUserId],
      foreignColumns: [organizationUsers.orgId, organizationUsers.id],
    }).onDelete("restrict"),

    uniqueIndex("ux_org_invitation_token").on(t.tokenHash),
    // one OPEN invite per identifier per org; old ones stay as history
    uniqueIndex("ux_org_invitation_pending_identifier")
      .on(t.orgId, t.identifier)
      .where(sql`${t.status} = 'pending'`),
    uniqueIndex("ux_org_invitation_pending_user")
      .on(t.orgId, t.inviteeUserId)
      .where(sql`${t.status} = 'pending'`),
    // sign-up auto-link and "my invitations" inbox
    index("ix_org_invitation_identifier_pending")
      .on(t.identifier)
      .where(sql`${t.status} = 'pending'`),
    index("ix_org_invitation_user_pending")
      .on(t.inviteeUserId)
      .where(sql`${t.status} = 'pending'`),
    index("ix_org_invitation_org_status").on(t.orgId, t.status),
    index("ix_org_invitation_role").on(t.roleId),

    check("ck_org_invitation_identifier_not_empty", sql`char_length(${t.identifier}) > 0`),
    check(
      "ck_org_invitation_accepted_link",
      sql`(${t.status} = 'accepted') = (${t.acceptedOrgUserId} is not null)`
    ),
    check("ck_org_invitation_expiry", sql`${t.expiresAt} > ${t.createdAt}`),
  ]
)

export type Organization = typeof organizations.$inferSelect
export type NewOrganization = typeof organizations.$inferInsert
export type OrganizationUser = typeof organizationUsers.$inferSelect
export type NewOrganizationUser = typeof organizationUsers.$inferInsert
export type OrganizationInvitation = typeof organizationInvitations.$inferSelect
export type NewOrganizationInvitation =
  typeof organizationInvitations.$inferInsert
