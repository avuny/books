import { beforeEach, describe, expect, it } from "vitest"
import { and, eq } from "@avuny/db"
import {
  currencies,
  organizationUsers,
  organizations,
  platformAuditEvents,
  sessions,
  timezones,
  userIdentifiers,
  users,
} from "@avuny/db"
import {
  PLATFORM_AUTH_COOKIE_NAME,
  PLATFORM_AUDIT_ACTIONS,
  PlatformUserErrorCode as Code,
  type PlatformAdminDto,
  type PlatformAuthSuccess,
  type PlatformAcceptInviteResponse,
  type PlatformUserDetail,
  type PlatformUserList,
} from "@avuny/contracts/platform-admin"
import { app } from "../../routes.js"
import { db } from "../../db.js"
import { resetPlatformTables } from "../../test-support/database.js"
import { syncPlatformRoles } from "../platform-role/platform-role.seed.js"
import { bootstrapPlatformAdmin } from "../platform-admin/platform-admin.bootstrap.js"
import { withFreshTotp } from "../../test-support/totp.js"
import { membershipSelect } from "./platform-user.service.js"

/** A4-03 tenant user screens over HTTP. */

interface ApiBody<T> {
  success: boolean
  data?: T
  code?: string
  message?: string
}

const request = async <T>(
  method: string,
  path: string,
  json?: unknown,
  cookie?: string
): Promise<{ status: number; body: ApiBody<T>; setCookie: string | null }> => {
  const res = await app.request(`/api${path}`, {
    method,
    headers: {
      ...(json !== undefined ? { "content-type": "application/json" } : {}),
      ...(cookie ? { cookie } : {}),
    },
    body: json === undefined ? undefined : JSON.stringify(json),
  })
  return {
    status: res.status,
    body: (await res.json()) as ApiBody<T>,
    setCookie: res.headers.get("set-cookie"),
  }
}

const get = <T>(path: string, cookie?: string) =>
  request<T>("GET", path, undefined, cookie)
const post = <T>(path: string, json?: unknown, cookie?: string) =>
  request<T>("POST", path, json, cookie)

const sessionCookieFrom = (setCookie: string | null): string => {
  expect(setCookie).toBeTruthy()
  const pair = setCookie!.split(";")[0]!
  expect(pair.startsWith(`${PLATFORM_AUTH_COOKIE_NAME}=`)).toBe(true)
  return pair
}

const PASSWORD = "correct horse battery staple"

/** Seeds roles, bootstraps the first super_admin and signs them in. */
const signInSuperAdmin = async (): Promise<{
  cookie: string
  admin: PlatformAdminDto
}> => {
  await syncPlatformRoles(db)
  const boot = await bootstrapPlatformAdmin(db, {
    email: "owner@avuny.dev",
    webAppUrl: "https://admin.example.com",
  })
  expect(boot.created).toBe(true)
  return acceptInviteAndSignIn(boot.inviteUrl!.split("token=")[1]!, "Owner One")
}

/** Full invite acceptance + TOTP enrollment; returns the session and admin. */
const acceptInviteAndSignIn = async (
  token: string,
  name: string
): Promise<{ cookie: string; admin: PlatformAdminDto }> => {
  const accept = await post<PlatformAcceptInviteResponse>(
    "/platform-auth/invites/accept",
    { token, name, password: PASSWORD }
  )
  expect(accept.status, JSON.stringify(accept.body)).toBe(200)
  const { enrollmentTicket, totpSecret } = accept.body.data!

  const enroll = await withFreshTotp(
    (code) =>
      post<PlatformAuthSuccess>("/platform-auth/invites/enroll-totp", {
        enrollmentTicket,
        code,
      }),
    totpSecret
  )
  expect(enroll.status, JSON.stringify(enroll.body)).toBe(200)
  return {
    cookie: sessionCookieFrom(enroll.setCookie),
    admin: enroll.body.data!.admin,
  }
}

beforeEach(async () => {
  await resetPlatformTables(db)
})

const seedUser = async () => {
  const tag = `${Date.now()}${Math.floor(Math.random() * 1000)}`
  const [user] = await db
    .insert(users)
    .values({ name: `User ${tag}`, passwordHash: "secret-hash" })
    .returning()
  const email = `user${tag}@usertest.example`
  await db.insert(userIdentifiers).values({
    userId: user!.id,
    type: "email",
    value: email,
    isPrimary: true,
    verifiedAt: new Date(),
  })
  for (const n of [1, 2]) {
    await db.insert(sessions).values({
      userId: user!.id,
      refreshTokenHash: `${tag}-${n}`.padEnd(64, "0"),
      platform: "web",
      expiresAt: new Date(Date.now() + 3600_000),
    })
  }
  return {
    user: user!,
    tag,
    email,
    cleanup: () => db.delete(users).where(eq(users.id, user!.id)),
  }
}

describe("tenant user screens (A4-03)", () => {
  it("lists, shows detail without secrets, disables, enables and revokes sessions", async () => {
    const { cookie } = await signInSuperAdmin()
    const s = await seedUser()
    let seededOrgId = ""
    try {
      // #1060: seed a membership through the actual organizationUsers ->
      // organizations join, with distinct membership and organization ids.
      await db
        .insert(currencies)
        .values({ code: "EGP", name: "Egyptian pound" })
        .onConflictDoNothing()
      await db.insert(timezones).values({ name: "UTC" }).onConflictDoNothing()
      const [org] = await db
        .insert(organizations)
        .values({
          code: `pu${s.tag.slice(-10)}`,
          name: `Org ${s.tag}`,
          defaultCurrency: "EGP",
          timezone: "UTC",
        })
        .returning()
      seededOrgId = org!.id
      const [membership] = await db
        .insert(organizationUsers)
        .values({
          orgId: org!.id,
          userId: s.user.id,
          type: "owner",
          username: "owner",
        })
        .returning()
      expect(membership!.id).not.toBe(org!.id)
      const list = await get<PlatformUserList>(
        `/platform-users?search=${s.tag}`,
        cookie
      )
      expect(list.status, JSON.stringify(list.body)).toBe(200)
      expect(list.body.data!.items.map((i) => i.id)).toEqual([s.user.id])
      expect(list.body.data!.items[0]!.email).toBe(s.email)

      const detail = await get<PlatformUserDetail>(
        `/platform-users/${s.user.id}`,
        cookie
      )
      expect(detail.body.data!.activeSessions).toBe(2)
      // #1060 value-shape through the real join: the organization id/code/name
      // land in their own fields and the organization id is the seeded org's,
      // not the membership row's. (The mapped Drizzle path maps by position,
      // so this alone would pass on the old select too; the generated-SQL
      // assertion below is the regression test.)
      expect(detail.body.data!.organizationCount).toBe(1)
      expect(detail.body.data!.memberships).toEqual([
        {
          organizationId: seededOrgId,
          organizationCode: `pu${s.tag.slice(-10)}`,
          organizationName: `Org ${s.tag}`,
          type: "owner",
          isActive: true,
          roles: [],
        },
      ])
      const raw = JSON.stringify(detail.body)
      expect(raw).not.toContain("secret-hash")
      expect(raw).not.toContain("refreshTokenHash")

      const noReason = await post(
        `/platform-users/${s.user.id}/disable`,
        {},
        cookie
      )
      expect(noReason.status).toBe(422)

      const off = await post<PlatformUserDetail>(
        `/platform-users/${s.user.id}/disable`,
        { reason: "abuse report" },
        cookie
      )
      expect(off.status, JSON.stringify(off.body)).toBe(200)
      expect(off.body.data!.status).toBe("suspended")
      expect(off.body.data!.suspendedReason).toBe("abuse report")
      expect(off.body.data!.activeSessions).toBe(0)

      const again = await post(
        `/platform-users/${s.user.id}/disable`,
        { reason: "x" },
        cookie
      )
      expect(again.status).toBe(409)
      expect(again.body.code).toBe(Code.ALREADY_DISABLED)

      const on = await post<PlatformUserDetail>(
        `/platform-users/${s.user.id}/enable`,
        undefined,
        cookie
      )
      expect(on.body.data!.status).toBe("active")
      const notOff = await post(
        `/platform-users/${s.user.id}/enable`,
        undefined,
        cookie
      )
      expect(notOff.body.code).toBe(Code.NOT_DISABLED)

      await db.insert(sessions).values({
        userId: s.user.id,
        refreshTokenHash: `${s.tag}-3`.padEnd(64, "0"),
        platform: "web",
        expiresAt: new Date(Date.now() + 3600_000),
      })
      const revoked = await post<{ revoked: number }>(
        `/platform-users/${s.user.id}/revoke-sessions`,
        undefined,
        cookie
      )
      expect(revoked.body.data!.revoked).toBe(1)

      const actions = (
        await db
          .select({ action: platformAuditEvents.action })
          .from(platformAuditEvents)
          .where(
            and(
              eq(platformAuditEvents.resource, "platform-user"),
              eq(platformAuditEvents.resourceId, s.user.id)
            )
          )
      ).map((a) => a.action)
      expect(actions).toEqual(
        expect.arrayContaining([
          PLATFORM_AUDIT_ACTIONS.USER_DISABLED,
          PLATFORM_AUDIT_ACTIONS.USER_ENABLED,
          PLATFORM_AUDIT_ACTIONS.USER_SESSIONS_REVOKED,
        ])
      )
    } finally {
      if (seededOrgId) {
        await db
          .delete(organizationUsers)
          .where(eq(organizationUsers.orgId, seededOrgId))
        await db
          .delete(organizations)
          .where(eq(organizations.id, seededOrgId))
      }
      await s.cleanup()
    }
  })

  it("404s an unknown user and rejects a bad cursor", async () => {
    const { cookie } = await signInSuperAdmin()
    const res = await get(
      "/platform-users/00000000-0000-4000-8000-000000000000",
      cookie
    )
    expect(res.status).toBe(404)
    expect(res.body.code).toBe(Code.USER_NOT_FOUND)
    const bad = await get("/platform-users?cursor=garbage", cookie)
    expect(bad.status).toBe(422)
    expect(bad.body.code).toBe(Code.INVALID_CURSOR)

    // A cursor that decodes to a timestamp and a non-uuid id must be refused here, not by
    // Postgres: an invalid uuid input would surface as a 500.
    const forged = Buffer.from("2026-12-01T09:00:00.000Z|abc").toString(
      "base64url"
    )
    const forgedRes = await get(`/platform-users?cursor=${forged}`, cookie)
    expect(forgedRes.status, JSON.stringify(forgedRes.body)).toBe(422)
    expect(forgedRes.body.code).toBe(Code.INVALID_CURSOR)
  })

  it("the generated SQL carries an explicit alias for every joined column", () => {
    // #1060: built from the service's own membership select object (not a
    // copy), so removing an alias there fails this. toSQL() renders without
    // executing.
    const sqlText = db
      .select(membershipSelect)
      .from(organizationUsers)
      .innerJoin(organizations, eq(organizations.id, organizationUsers.orgId))
      .toSQL().sql
    for (const alias of [
      "organization_user_id",
      "organization_id",
      "organization_code",
      "organization_name",
    ]) {
      expect(sqlText).toContain(`as "${alias}"`)
    }
  })
})
