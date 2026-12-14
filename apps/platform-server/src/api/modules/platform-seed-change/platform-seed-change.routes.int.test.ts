import { beforeEach, describe, expect, it } from "vitest"
import { and, eq } from "@avuny/db"
import {
  platformAuditEvents,
  rolePermissions,
  seedChangeRequests,
} from "@avuny/db"
import {
  PLATFORM_AUDIT_ACTIONS,
  PLATFORM_AUTH_COOKIE_NAME,
  PlatformSeedChangeErrorCode as Code,
  type PlatformAdminDto,
  type PlatformAuthSuccess,
  type PlatformAcceptInviteResponse,
  type PlatformSeedChange,
} from "@avuny/contracts/platform-admin"
import { app } from "../../routes.js"
import { db } from "../../db.js"
import { resetPlatformTables } from "../../test-support/database.js"
import { syncPlatformRoles } from "../platform-role/platform-role.seed.js"
import { bootstrapPlatformAdmin } from "../platform-admin/platform-admin.bootstrap.js"
import { withFreshTotp } from "../../test-support/totp.js"

/** A3-03 seed change requests over HTTP. */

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
  await db.delete(seedChangeRequests)
})

const op = (o: "add" | "remove", resource: string, action: string) => ({
  op: o,
  effect: "allow",
  resource,
  action,
  resourceId: "*",
})

describe("seed change requests (A3-03)", () => {
  it("proposes, shows the diff, exports a patch, closes, and applies nothing", async () => {
    const { cookie } = await signInSuperAdmin()
    const grantsBefore = await db.select().from(rolePermissions)

    const created = await post<PlatformSeedChange>(
      "/platform-seed-changes",
      {
        roleName: "Team manager",
        title: "Let team managers edit roles",
        reason: "Support asked for it",
        ops: [op("add", "role", "update")],
      },
      cookie
    )
    expect(created.status, JSON.stringify(created.body)).toBe(200)
    expect(created.body.data!.gained).toEqual(["role:update"])
    expect(created.body.data!.lost).toEqual([])
    expect(created.body.data!.status).toBe("open")
    const id = created.body.data!.id

    const exported = await post<PlatformSeedChange>(
      `/platform-seed-changes/${id}/export`,
      undefined,
      cookie
    )
    expect(exported.status).toBe(200)
    expect(exported.body.data!.status).toBe("exported")
    expect(exported.body.data!.patch).toContain(
      '+      allow("role", "update"),'
    )

    const closed = await post<PlatformSeedChange>(
      `/platform-seed-changes/${id}/close`,
      undefined,
      cookie
    )
    expect(closed.body.data!.status).toBe("closed")
    const again = await post(
      `/platform-seed-changes/${id}/export`,
      undefined,
      cookie
    )
    expect(again.status).toBe(409)
    expect(again.body.code).toBe(Code.REQUEST_CLOSED)

    const actions = (
      await db
        .select({ action: platformAuditEvents.action })
        .from(platformAuditEvents)
        .where(
          and(
            eq(platformAuditEvents.resource, "platform-seed-change"),
            eq(platformAuditEvents.resourceId, id)
          )
        )
    ).map((a) => a.action)
    expect(actions).toEqual(
      expect.arrayContaining([
        PLATFORM_AUDIT_ACTIONS.SEED_CHANGE_CREATED,
        PLATFORM_AUDIT_ACTIONS.SEED_CHANGE_EXPORTED,
        PLATFORM_AUDIT_ACTIONS.SEED_CHANGE_CLOSED,
      ])
    )

    // Nothing was applied to any role.
    expect(await db.select().from(rolePermissions)).toEqual(grantsBefore)
  })

  it("rejects an unknown role and invalid operations", async () => {
    const { cookie } = await signInSuperAdmin()
    const noRole = await post(
      "/platform-seed-changes",
      {
        roleName: "Nope",
        title: "t",
        reason: "r",
        ops: [op("add", "role", "update")],
      },
      cookie
    )
    expect(noRole.status).toBe(404)
    expect(noRole.body.code).toBe(Code.ROLE_NOT_FOUND)

    const bad = await post(
      "/platform-seed-changes",
      {
        roleName: "Viewer",
        title: "t",
        reason: "r",
        ops: [op("add", "not_a_resource", "read")],
      },
      cookie
    )
    expect(bad.status).toBe(422)
    expect(bad.body.code).toBe(Code.CHANGE_INVALID)
  })

  it("lists role defaults from code", async () => {
    const { cookie } = await signInSuperAdmin()
    const res = await get<{ roles: { name: string }[] }>(
      "/platform-role-defaults",
      cookie
    )
    expect(res.body.data!.roles.map((r) => r.name)).toContain("Viewer")
  })
})
