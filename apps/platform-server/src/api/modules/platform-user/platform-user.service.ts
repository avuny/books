import {
  and,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  lt,
  or,
  sql,
} from "@avuny/db"
import {
  organizationUserRoles,
  organizationUsers,
  organizations,
  roles,
  sessions,
  userIdentifiers,
  users,
  type DB,
  type PlatformAdmin,
} from "@avuny/db"
import {
  PLATFORM_AUDIT_ACTIONS,
  PlatformUserErrorCode as Code,
  type PlatformDisableUser,
  type PlatformUserDetail,
  type PlatformUserList,
  type PlatformUserListQuery,
} from "@avuny/contracts/platform-admin"
import { fail, ok, type Result } from "@avuny/utils"
import { writePlatformAudit } from "../platform-auth/platform-auth.audit.js"
import type { RequestContext } from "../platform-auth/platform-auth.service.js"

/**
 * Tenant users screens (A4-03): list, detail, disable or enable, revoke sessions. Replaces the old
 * /admin routes. Never selects password hashes or session token hashes (PA-R11). Lists use keyset
 * pagination (PA-R13). Every action is audited with the acting platform admin.
 */

type R<T> = Result<T, Code>
const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null)

const encodeCursor = (createdAt: Date, id: string) =>
  Buffer.from(`${createdAt.toISOString()}|${id}`).toString("base64url")
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * A cursor we minted, or null. The id is checked against the uuid shape the column takes: a cursor
 * that decodes to a non-uuid would otherwise reach Postgres and come back as a query error, which
 * the route reports as a 500 instead of the 422 a bad cursor deserves.
 */
function decodeCursor(cursor: string): { createdAt: Date; id: string } | null {
  try {
    const [ts, id] = Buffer.from(cursor, "base64url").toString().split("|")
    const createdAt = new Date(ts ?? "")
    return !id || !UUID_RE.test(id) || Number.isNaN(createdAt.getTime())
      ? null
      : { createdAt, id }
  } catch {
    return null
  }
}

async function primaryEmails(db: DB, ids: string[]) {
  const map = new Map<string, string>()
  if (ids.length === 0) return map
  const rows = await db
    .select({ userId: userIdentifiers.userId, value: userIdentifiers.value })
    .from(userIdentifiers)
    .where(
      and(
        inArray(userIdentifiers.userId, ids),
        eq(userIdentifiers.type, "email"),
        eq(userIdentifiers.isPrimary, true)
      )
    )
  for (const r of rows) map.set(r.userId, r.value)
  return map
}

async function orgCounts(db: DB, ids: string[]) {
  const map = new Map<string, number>()
  if (ids.length === 0) return map
  const rows = await db
    .select({ userId: organizationUsers.userId, n: count() })
    .from(organizationUsers)
    .where(
      and(
        inArray(organizationUsers.userId, ids),
        eq(organizationUsers.isActive, true)
      )
    )
    .groupBy(organizationUsers.userId)
  for (const r of rows) map.set(r.userId, Number(r.n))
  return map
}

export async function listUsers(
  db: DB,
  q: PlatformUserListQuery
): Promise<R<PlatformUserList>> {
  const cursor = q.cursor ? decodeCursor(q.cursor) : null
  if (q.cursor && !cursor)
    return fail({ error: Code.INVALID_CURSOR, msg: "Invalid cursor" })
  const term = q.search ? `%${q.search.replace(/[\\%_]/g, "\\$&")}%` : null
  const conds = [
    q.status ? eq(users.status, q.status) : undefined,
    term
      ? or(
          ilike(users.name, term),
          sql`exists (select 1 from ${userIdentifiers} ui where ui.user_id = ${users.id} and ui.value ilike ${term})`
        )
      : undefined,
    cursor
      ? or(
          lt(users.createdAt, cursor.createdAt),
          and(eq(users.createdAt, cursor.createdAt), lt(users.id, cursor.id))
        )
      : undefined,
  ].filter((c) => c !== undefined)

  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      status: users.status,
      lastSignInAt: users.lastSignInAt,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(and(...conds))
    .orderBy(desc(users.createdAt), desc(users.id))
    .limit(q.limit + 1)
  const page = rows.slice(0, q.limit)
  const ids = page.map((r) => r.id)
  const [emails, counts] = await Promise.all([
    primaryEmails(db, ids),
    orgCounts(db, ids),
  ])
  const last = page[page.length - 1]
  return ok({
    data: {
      items: page.map((r) => ({
        id: r.id,
        name: r.name,
        email: emails.get(r.id) ?? null,
        status: r.status,
        lastSignInAt: iso(r.lastSignInAt),
        organizationCount: counts.get(r.id) ?? 0,
        createdAt: r.createdAt.toISOString(),
      })),
      nextCursor:
        rows.length > q.limit && last
          ? encodeCursor(last.createdAt, last.id)
          : null,
    },
  })
}

export async function getUser(
  db: DB,
  userId: string
): Promise<R<PlatformUserDetail>> {
  const [u] = await db
    .select({
      id: users.id,
      name: users.name,
      status: users.status,
      suspendedAt: users.suspendedAt,
      suspendedReason: users.suspendedReason,
      lastSignInAt: users.lastSignInAt,
      lastActiveAt: users.lastActiveAt,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, userId))
  if (!u) return fail({ error: Code.USER_NOT_FOUND, msg: "User not found" })

  const identifiers = await db
    .select({
      type: userIdentifiers.type,
      value: userIdentifiers.value,
      isPrimary: userIdentifiers.isPrimary,
      verifiedAt: userIdentifiers.verifiedAt,
    })
    .from(userIdentifiers)
    .where(eq(userIdentifiers.userId, userId))
  const members = await db
    .select({
      id: organizationUsers.id,
      type: organizationUsers.type,
      isActive: organizationUsers.isActive,
      organizationId: organizations.id,
      organizationCode: organizations.code,
      organizationName: organizations.name,
    })
    .from(organizationUsers)
    .innerJoin(organizations, eq(organizations.id, organizationUsers.orgId))
    .where(eq(organizationUsers.userId, userId))
  const roleRows = members.length
    ? await db
        .select({
          orgUserId: organizationUserRoles.orgUserId,
          name: roles.name,
        })
        .from(organizationUserRoles)
        .innerJoin(roles, eq(roles.id, organizationUserRoles.roleId))
        .where(
          inArray(
            organizationUserRoles.orgUserId,
            members.map((m) => m.id)
          )
        )
    : []
  const [active] = await db
    .select({ n: count() })
    .from(sessions)
    .where(
      and(
        eq(sessions.userId, userId),
        isNull(sessions.revokedAt),
        sql`${sessions.expiresAt} > now()`
      )
    )
  const emails = await primaryEmails(db, [userId])
  const counts = await orgCounts(db, [userId])

  return ok({
    data: {
      id: u.id,
      name: u.name,
      email: emails.get(userId) ?? null,
      status: u.status,
      lastSignInAt: iso(u.lastSignInAt),
      organizationCount: counts.get(userId) ?? 0,
      createdAt: u.createdAt.toISOString(),
      suspendedAt: iso(u.suspendedAt),
      suspendedReason: u.suspendedReason,
      lastActiveAt: iso(u.lastActiveAt),
      identifiers: identifiers.map((i) => ({
        type: i.type,
        value: i.value,
        isPrimary: i.isPrimary,
        verified: i.verifiedAt !== null,
      })),
      memberships: members.map((m) => ({
        organizationId: m.organizationId,
        organizationCode: m.organizationCode,
        organizationName: m.organizationName,
        type: m.type,
        isActive: m.isActive,
        roles: roleRows.filter((r) => r.orgUserId === m.id).map((r) => r.name),
      })),
      activeSessions: Number(active?.n ?? 0),
    },
  })
}

/** Disable = the old "suspend": status flips, every live session is revoked, a reason is kept. */
export async function disableUser(
  db: DB,
  admin: PlatformAdmin,
  userId: string,
  input: PlatformDisableUser,
  ctx: RequestContext
): Promise<R<PlatformUserDetail>> {
  const err = await db.transaction(async (tx) => {
    const [u] = await tx
      .select({ status: users.status, platformRole: users.platformRole })
      .from(users)
      .where(eq(users.id, userId))
      .for("update")
    if (!u) return Code.USER_NOT_FOUND
    if (u.platformRole === "admin") return Code.PROTECTED_USER
    if (u.status === "suspended") return Code.ALREADY_DISABLED
    const now = new Date()
    await tx
      .update(users)
      .set({
        status: "suspended",
        suspendedAt: now,
        suspendedReason: input.reason,
      })
      .where(eq(users.id, userId))
    const revoked = await tx
      .update(sessions)
      .set({ revokedAt: now, revokedReason: "suspended" })
      .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)))
      .returning({ id: sessions.id })
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.USER_DISABLED,
      resource: "platform-user",
      resourceId: userId,
      after: { reason: input.reason, sessionsRevoked: revoked.length },
      ipAddress: ctx.ipAddress,
    })
    return null
  })
  if (err) return fail({ error: err, msg: err })
  return getUser(db, userId)
}

export async function enableUser(
  db: DB,
  admin: PlatformAdmin,
  userId: string,
  ctx: RequestContext
): Promise<R<PlatformUserDetail>> {
  const err = await db.transaction(async (tx) => {
    const [u] = await tx
      .select({ status: users.status })
      .from(users)
      .where(eq(users.id, userId))
      .for("update")
    if (!u) return Code.USER_NOT_FOUND
    if (u.status !== "suspended") return Code.NOT_DISABLED
    await tx
      .update(users)
      .set({ status: "active", suspendedAt: null, suspendedReason: null })
      .where(eq(users.id, userId))
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.USER_ENABLED,
      resource: "platform-user",
      resourceId: userId,
      ipAddress: ctx.ipAddress,
    })
    return null
  })
  if (err) return fail({ error: err, msg: err })
  return getUser(db, userId)
}

export async function revokeUserSessions(
  db: DB,
  admin: PlatformAdmin,
  userId: string,
  ctx: RequestContext
): Promise<R<{ revoked: number }>> {
  const result = await db.transaction(async (tx) => {
    const [u] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, userId))
    if (!u) return null
    const revoked = await tx
      .update(sessions)
      .set({ revokedAt: new Date(), revokedReason: "admin" })
      .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)))
      .returning({ id: sessions.id })
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.USER_SESSIONS_REVOKED,
      resource: "platform-user",
      resourceId: userId,
      after: { revoked: revoked.length },
      ipAddress: ctx.ipAddress,
    })
    return revoked.length
  })
  if (result === null)
    return fail({ error: Code.USER_NOT_FOUND, msg: "User not found" })
  return ok({ data: { revoked: result } })
}
