import { and, asc, eq, ilike, isNull, or, sql, type SQL } from "drizzle-orm"
import {
  POS_PIN_LOCKOUT_MINUTES,
  POS_PIN_MAX_FAILED_ATTEMPTS,
  POS_PIN_ORG_THROTTLE_WINDOW_MINUTES,
  type PosPinStatus,
} from "@avuny/contracts"
import {
  organizationPosPinThrottles,
  organizationUserPosCredentials,
  organizationUserRoles,
  organizationUsers,
  organizations,
  userIdentifiers,
  users,
  type DB,
  type NewOrganizationUser,
  type Organization,
  type OrganizationPosPinThrottle,
  type OrganizationUser,
  type OrganizationUserPosCredential,
  type OrgMemberType,
  type Tx,
} from "@avuny/db"
import { isUniqueViolation } from "../shared/pg-errors.js"

// Index names from packages/db/src/schema/organization/organizations.ts
const UX_MEMBER = "ux_org_user_member"
const UX_USERNAME = "ux_org_user_username"

export type MemberWithPrimaryIdentifier = {
  member: OrganizationUser
  primaryIdentifier: {
    type: "email" | "phone" | "username"
    value: string
  } | null
}

export type MemberWithOrganizationAndUser = {
  membership: OrganizationUser
  org: OrganizationSummary
  userStatus: string
}

export type OrganizationUserWriteResult =
  | { ok: true; row: OrganizationUser }
  | { ok: false; reason: "username_taken" | "already_member" | "not_found" }

export type OrganizationSummary = Pick<
  Organization,
  "id" | "code" | "name" | "status" | "deletedAt"
>

export type MembershipWithOrganization = {
  membership: OrganizationUser
  org: OrganizationSummary
}

export type ListMembersFilter = {
  isActive?: boolean
  search?: string
  page: number
  pageSize: number
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`)

const orgSummaryColumns = {
  id: organizations.id,
  code: organizations.code,
  name: organizations.name,
  status: organizations.status,
  deletedAt: organizations.deletedAt,
}

/**
 * Pure Drizzle access for `organization_users`.
 * Every method takes an optional `tx` so services can compose them atomically.
 */
export function createOrganizationUserRepository({ db }: { db: DB }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  return {
    transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return db.transaction(fn)
    },

    /**
     * Serializes every membership / invitation mutation of ONE organization
     * (limit checks, username checks, invite + accept). Released at commit/rollback.
     * Always take it FIRST inside a transaction so lock order stays consistent.
     */
    async lockOrgMembership(orgId: string, tx: Tx): Promise<void> {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${`org_members:${orgId}`}, 0))`
      )
    },

    async findOrganization(
      orgId: string,
      tx?: Tx
    ): Promise<OrganizationSummary | null> {
      const [row] = await exec(tx)
        .select(orgSummaryColumns)
        .from(organizations)
        .where(eq(organizations.id, orgId))
        .limit(1)
      return row ?? null
    },

    async findById(
      orgId: string,
      id: string,
      tx?: Tx
    ): Promise<OrganizationUser | null> {
      const [row] = await exec(tx)
        .select()
        .from(organizationUsers)
        .where(
          and(eq(organizationUsers.orgId, orgId), eq(organizationUsers.id, id))
        )
        .limit(1)
      return row ?? null
    },

    /**
     * The LIVE membership of one user in one organization, or null.
     *
     * `removed_at is null` is not decoration: the unique indexes on (org, user) and
     * (org, username) are partial on it (#1629), so a person who was removed and rejoined has a
     * historical row and a live one. Without the filter this could return the historical row —
     * `removed_by` attribution, ownership transfer and membership touches would all act on a
     * membership that no longer exists.
     */
    async findByOrgAndUser(
      orgId: string,
      userId: string,
      tx?: Tx
    ): Promise<OrganizationUser | null> {
      const [row] = await exec(tx)
        .select()
        .from(organizationUsers)
        .where(
          and(
            eq(organizationUsers.orgId, orgId),
            eq(organizationUsers.userId, userId),
            isNull(organizationUsers.removedAt)
          )
        )
        .limit(1)
      return row ?? null
    },

    async findByUsername(
      orgId: string,
      username: string,
      tx?: Tx
    ): Promise<OrganizationUser | null> {
      const [row] = await exec(tx)
        .select()
        .from(organizationUsers)
        .where(
          and(
            eq(organizationUsers.orgId, orgId),
            eq(organizationUsers.username, username)
          )
        )
        .limit(1)
      return row ?? null
    },

    async list(
      orgId: string,
      f: ListMembersFilter,
      tx?: Tx
    ): Promise<{ rows: MemberWithPrimaryIdentifier[]; total: number }> {
      const conditions: SQL[] = [eq(organizationUsers.orgId, orgId)]
      if (f.isActive !== undefined)
        conditions.push(eq(organizationUsers.isActive, f.isActive))
      if (f.search) {
        const pattern = `%${escapeLike(f.search)}%`
        conditions.push(
          or(
            ilike(organizationUsers.username, pattern),
            ilike(userIdentifiers.value, pattern)
          )!
        )
      }
      const where = and(...conditions)

      const rows = await exec(tx)
        .select({
          member: organizationUsers,
          primaryIdentifierType: userIdentifiers.type,
          primaryIdentifierValue: userIdentifiers.value,
        })
        .from(organizationUsers)
        .leftJoin(
          userIdentifiers,
          and(
            eq(userIdentifiers.userId, organizationUsers.userId),
            eq(userIdentifiers.isPrimary, true)
          )
        )
        .where(where)
        .orderBy(asc(organizationUsers.createdAt), asc(organizationUsers.id))
        .limit(f.pageSize)
        .offset((f.page - 1) * f.pageSize)

      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(organizationUsers)
        .leftJoin(
          userIdentifiers,
          and(
            eq(userIdentifiers.userId, organizationUsers.userId),
            eq(userIdentifiers.isPrimary, true)
          )
        )
        .where(where)

      const items: MemberWithPrimaryIdentifier[] = rows.map((r) => ({
        member: r.member,
        primaryIdentifier:
          r.primaryIdentifierType && r.primaryIdentifierValue
            ? {
                type: r.primaryIdentifierType,
                value: r.primaryIdentifierValue,
              }
            : null,
      }))

      return { rows: items, total: counted?.total ?? 0 }
    },

    async countActiveByType(
      orgId: string,
      type: OrgMemberType,
      tx?: Tx
    ): Promise<number> {
      const [row] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(organizationUsers)
        .where(
          and(
            eq(organizationUsers.orgId, orgId),
            eq(organizationUsers.type, type),
            eq(organizationUsers.isActive, true)
          )
        )
      return row?.total ?? 0
    },

    /** The organization switcher: active memberships, most recently used first. */
    async listForUser(
      userId: string,
      tx?: Tx
    ): Promise<MembershipWithOrganization[]> {
      const rows = await exec(tx)
        .select({ membership: organizationUsers, org: orgSummaryColumns })
        .from(organizationUsers)
        .innerJoin(organizations, eq(organizations.id, organizationUsers.orgId))
        .where(
          and(
            eq(organizationUsers.userId, userId),
            eq(organizationUsers.isActive, true),
            sql`${organizations.deletedAt} is null`
          )
        )
        .orderBy(
          sql`${organizationUsers.lastAccessedAt} desc nulls last`,
          asc(organizationUsers.createdAt)
        )
      return rows
    },

    async insert(
      values: NewOrganizationUser,
      tx?: Tx
    ): Promise<OrganizationUserWriteResult> {
      try {
        const [row] = await exec(tx)
          .insert(organizationUsers)
          .values(values)
          .returning()
        return row ? { ok: true, row } : { ok: false, reason: "not_found" }
      } catch (err) {
        if (isUniqueViolation(err, UX_USERNAME))
          return { ok: false, reason: "username_taken" }
        if (isUniqueViolation(err, UX_MEMBER))
          return { ok: false, reason: "already_member" }
        throw err
      }
    },

    async updateUsername(
      orgId: string,
      id: string,
      username: string,
      tx?: Tx
    ): Promise<OrganizationUserWriteResult> {
      try {
        const [row] = await exec(tx)
          .update(organizationUsers)
          .set({ username })
          .where(
            and(eq(organizationUsers.orgId, orgId), eq(organizationUsers.id, id))
          )
          .returning()
        return row ? { ok: true, row } : { ok: false, reason: "not_found" }
      } catch (err) {
        if (isUniqueViolation(err, UX_USERNAME))
          return { ok: false, reason: "username_taken" }
        throw err
      }
    },

    async setActive(
      orgId: string,
      id: string,
      isActive: boolean,
      tx?: Tx
    ): Promise<OrganizationUser | null> {
      const [row] = await exec(tx)
        .update(organizationUsers)
        .set({ isActive })
        .where(
          and(eq(organizationUsers.orgId, orgId), eq(organizationUsers.id, id))
        )
        .returning()
      return row ?? null
    },

    /** Re-activates an offboarded member (history stays intact) and optionally renames. */
    async reactivate(
      orgId: string,
      id: string,
      username: string,
      tx?: Tx
    ): Promise<OrganizationUserWriteResult> {
      try {
        const [row] = await exec(tx)
          .update(organizationUsers)
          .set({ isActive: true, username })
          .where(
            and(eq(organizationUsers.orgId, orgId), eq(organizationUsers.id, id))
          )
          .returning()
        return row ? { ok: true, row } : { ok: false, reason: "not_found" }
      } catch (err) {
        if (isUniqueViolation(err, UX_USERNAME))
          return { ok: false, reason: "username_taken" }
        throw err
      }
    },

    /**
     * Ends a membership (#1629). The row stays — documents, audit rows and role history keep
     * pointing at it — and access stops here: `is_active = false` also makes the POS pin
     * unusable, because pos-pin.service refuses an inactive membership.
     */
    async markRemoved(
      orgId: string,
      id: string,
      removedAt: Date,
      removedBy: string | null,
      tx?: Tx
    ): Promise<OrganizationUser | null> {
      const [row] = await exec(tx)
        .update(organizationUsers)
        .set({ removedAt, removedBy, isActive: false, isPosPinEligible: false })
        .where(
          and(eq(organizationUsers.orgId, orgId), eq(organizationUsers.id, id))
        )
        .returning()
      return row ?? null
    },

    /** Drops every role assignment of a member and returns the role ids that were held. */
    async clearRoles(
      orgId: string,
      memberId: string,
      tx?: Tx
    ): Promise<string[]> {
      const rows = await exec(tx)
        .delete(organizationUserRoles)
        .where(
          and(
            eq(organizationUserRoles.orgId, orgId),
            eq(organizationUserRoles.orgUserId, memberId)
          )
        )
        .returning({ roleId: organizationUserRoles.roleId })
      return rows.map((r) => r.roleId)
    },

    async touch(
      orgId: string,
      id: string,
      at: Date,
      tx?: Tx
    ): Promise<void> {
      await exec(tx)
        .update(organizationUsers)
        .set({ lastAccessedAt: at })
        .where(
          and(eq(organizationUsers.orgId, orgId), eq(organizationUsers.id, id))
        )
    },

    /**
     * Swaps owner -> managed and managed -> owner. `type` is immutable (trigger), so the
     * trigger must honor the transaction-local flag set here. Demote first: the partial
     * unique index `ux_org_one_owner` is checked per statement.
     * Returns the new owner row, or null if the target no longer qualifies (caller must
     * throw to roll back).
     */
    async transferOwnership(
      p: { orgId: string; fromId: string; toId: string },
      tx: Tx
    ): Promise<OrganizationUser | null> {
      await tx.execute(
        sql`select set_config('app.org_user_type_change', 'on', true)`
      )
      await tx
        .update(organizationUsers)
        .set({ type: "managed" })
        .where(
          and(
            eq(organizationUsers.orgId, p.orgId),
            eq(organizationUsers.id, p.fromId),
            eq(organizationUsers.type, "owner")
          )
        )
      const [row] = await tx
        .update(organizationUsers)
        .set({ type: "owner" })
        .where(
          and(
            eq(organizationUsers.orgId, p.orgId),
            eq(organizationUsers.id, p.toId),
            eq(organizationUsers.type, "managed"),
            eq(organizationUsers.isActive, true)
          )
        )
        .returning()
      return row ?? null
    },

    /* ---------- POS PIN credentials & durable throttling ---------- */

    async findMemberWithOrgAndUser(
      orgId: string,
      memberId: string,
      tx?: Tx
    ): Promise<MemberWithOrganizationAndUser | null> {
      const [row] = await exec(tx)
        .select({
          membership: organizationUsers,
          org: orgSummaryColumns,
          userStatus: users.status,
        })
        .from(organizationUsers)
        .innerJoin(organizations, eq(organizations.id, organizationUsers.orgId))
        .innerJoin(users, eq(users.id, organizationUsers.userId))
        .where(
          and(
            eq(organizationUsers.orgId, orgId),
            eq(organizationUsers.id, memberId)
          )
        )
        .limit(1)
      return row ?? null
    },

    async findByOrgAndUserWithOrgAndUser(
      orgId: string,
      userId: string,
      tx?: Tx
    ): Promise<MemberWithOrganizationAndUser | null> {
      const [row] = await exec(tx)
        .select({
          membership: organizationUsers,
          org: orgSummaryColumns,
          userStatus: users.status,
        })
        .from(organizationUsers)
        .innerJoin(organizations, eq(organizations.id, organizationUsers.orgId))
        .innerJoin(users, eq(users.id, organizationUsers.userId))
        .where(
          and(
            eq(organizationUsers.orgId, orgId),
            eq(organizationUsers.userId, userId)
          )
        )
        .limit(1)
      return row ?? null
    },

    async setPosPinEligibility(
      orgId: string,
      memberId: string,
      isPosPinEligible: boolean,
      tx?: Tx
    ): Promise<OrganizationUser | null> {
      const [row] = await exec(tx)
        .update(organizationUsers)
        .set({ isPosPinEligible })
        .where(
          and(
            eq(organizationUsers.orgId, orgId),
            eq(organizationUsers.id, memberId)
          )
        )
        .returning()
      return row ?? null
    },

    async findPosPinCredential(
      orgId: string,
      memberId: string,
      tx?: Tx,
      opts: { forUpdate?: boolean } = {}
    ): Promise<OrganizationUserPosCredential | null> {
      const query = exec(tx)
        .select()
        .from(organizationUserPosCredentials)
        .where(
          and(
            eq(organizationUserPosCredentials.orgId, orgId),
            eq(organizationUserPosCredentials.orgUserId, memberId)
          )
        )
        .limit(1)
      const [row] = await (opts.forUpdate ? query.for("update") : query)
      return row ?? null
    },

    async upsertPosPinCredential(
      orgId: string,
      memberId: string,
      values: {
        status: PosPinStatus
        pinHash: string | null
        pinSalt: string | null
        pinIterations?: number | null
        pinPepperVersion?: number | null
        enrolledAt?: Date | null
        pinUpdatedAt?: Date | null
        resetAt?: Date | null
        resetByUserId?: string | null
        revokedAt?: Date | null
        revokedByUserId?: string | null
        failedAttempts?: number
        failureWindowStartedAt?: Date | null
        lockedUntil?: Date | null
      },
      tx?: Tx
    ): Promise<OrganizationUserPosCredential> {
      const [row] = await exec(tx)
        .insert(organizationUserPosCredentials)
        .values({
          orgId,
          orgUserId: memberId,
          ...values,
        })
        .onConflictDoUpdate({
          target: organizationUserPosCredentials.orgUserId,
          set: values,
        })
        .returning()
      if (!row) {
        throw new Error("POS PIN credential upsert returned no row")
      }
      return row
    },

    async findOrgPosPinThrottle(
      orgId: string,
      tx?: Tx
    ): Promise<OrganizationPosPinThrottle | null> {
      const [row] = await exec(tx)
        .select()
        .from(organizationPosPinThrottles)
        .where(eq(organizationPosPinThrottles.orgId, orgId))
        .limit(1)
      return row ?? null
    },

    /**
     * Atomically records a failed PIN attempt on both the membership credential row
     * (rolling 15m window, locks for 15m at 5 failures) and the organization throttle row
     * (rolling 15m window, throttles at 50 failures) inside the caller's transaction.
     */
    async recordPosPinFailureAtomic(
      orgId: string,
      memberId: string,
      now: Date,
      tx: Tx
    ): Promise<{
      credential: OrganizationUserPosCredential
      justLocked: boolean
      orgFailedAttempts: number
    }> {
      const memberWindowCutoff = new Date(
        now.getTime() - POS_PIN_LOCKOUT_MINUTES * 60_000
      )
      const lockoutUntil = new Date(
        now.getTime() + POS_PIN_LOCKOUT_MINUTES * 60_000
      )

      const [existing] = await tx
        .select()
        .from(organizationUserPosCredentials)
        .where(
          and(
            eq(organizationUserPosCredentials.orgId, orgId),
            eq(organizationUserPosCredentials.orgUserId, memberId)
          )
        )
        .for("update")
        .limit(1)

      if (!existing) {
        throw new Error("POS PIN credential not found during failure recording")
      }

      const windowExpired =
        !existing.failureWindowStartedAt ||
        existing.failureWindowStartedAt <= memberWindowCutoff
      const nextFailures = windowExpired ? 1 : existing.failedAttempts + 1
      const nextWindowStart = windowExpired
        ? now
        : existing.failureWindowStartedAt
      const justLocked = nextFailures >= POS_PIN_MAX_FAILED_ATTEMPTS
      const nextLockedUntil = justLocked ? lockoutUntil : existing.lockedUntil

      const [updatedCred] = await tx
        .update(organizationUserPosCredentials)
        .set({
          failedAttempts: nextFailures,
          failureWindowStartedAt: nextWindowStart,
          lockedUntil: nextLockedUntil,
        })
        .where(
          and(
            eq(organizationUserPosCredentials.orgId, orgId),
            eq(organizationUserPosCredentials.orgUserId, memberId)
          )
        )
        .returning()

      const orgWindowCutoff = new Date(
        now.getTime() - POS_PIN_ORG_THROTTLE_WINDOW_MINUTES * 60_000
      )

      const [orgThrottle] = await tx
        .insert(organizationPosPinThrottles)
        .values({
          orgId,
          failedAttempts: 1,
          windowStartedAt: now,
        })
        .onConflictDoUpdate({
          target: organizationPosPinThrottles.orgId,
          set: {
            failedAttempts: sql`case when ${organizationPosPinThrottles.windowStartedAt} is null or ${organizationPosPinThrottles.windowStartedAt} <= ${orgWindowCutoff} then 1 else ${organizationPosPinThrottles.failedAttempts} + 1 end`,
            windowStartedAt: sql`case when ${organizationPosPinThrottles.windowStartedAt} is null or ${organizationPosPinThrottles.windowStartedAt} <= ${orgWindowCutoff} then ${now} else ${organizationPosPinThrottles.windowStartedAt} end`,
          },
        })
        .returning()

      return {
        credential: updatedCred!,
        justLocked,
        orgFailedAttempts: orgThrottle?.failedAttempts ?? 1,
      }
    },

    async clearPosPinFailures(
      orgId: string,
      memberId: string,
      now: Date,
      tx?: Tx
    ): Promise<OrganizationUserPosCredential | null> {
      const [row] = await exec(tx)
        .update(organizationUserPosCredentials)
        .set({
          failedAttempts: 0,
          failureWindowStartedAt: null,
          lockedUntil: null,
          lastVerifiedAt: now,
        })
        .where(
          and(
            eq(organizationUserPosCredentials.orgId, orgId),
            eq(organizationUserPosCredentials.orgUserId, memberId)
          )
        )
        .returning()
      return row ?? null
    },
  }
}

export type OrganizationUserRepository = ReturnType<
  typeof createOrganizationUserRepository
>
