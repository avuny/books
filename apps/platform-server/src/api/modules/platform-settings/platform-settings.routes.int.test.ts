import { beforeEach, describe, expect, it } from "vitest"
import { and, eq } from "@avuny/db"
import { plans, platformAuditEvents, platformSettings } from "@avuny/db"
import {
  PLATFORM_AUDIT_ACTIONS,
  PLATFORM_AUTH_COOKIE_NAME,
  PlatformSettingsErrorCode as Code,
  type PlatformAdminDto,
  type PlatformAuthSuccess,
  type PlatformAcceptInviteResponse,
} from "@avuny/contracts/platform-admin"
import {
  DEFAULT_NEW_ORG_DEFAULTS,
  type NewOrgDefaults,
} from "@avuny/contracts/entitlement"
import {
  NEW_ORG_DEFAULTS_SETTING_KEY,
  loadNewOrgDefaults,
} from "@avuny/entitlements"

import { app } from "../../routes.js"
import { db } from "../../db.js"
import { resetPlatformTables } from "../../test-support/database.js"
import { syncPlatformRoles } from "../platform-role/platform-role.seed.js"
import { bootstrapPlatformAdmin } from "../platform-admin/platform-admin.bootstrap.js"
import { withFreshTotp } from "../../test-support/totp.js"

/**
 * #1088: the defaults a new organization starts on, over HTTP.
 *
 * The point of the read path is that the screen and the creation path (#1089) read the same
 * accessor, so the last case reads the row back through `loadNewOrgDefaults` rather than through
 * the route that wrote it.
 */

interface ApiBody<T> {
  success: boolean
  data?: T
  code?: string
  message?: string
  /** Present on a VALIDATION_ERROR: one entry per rejected field. */
  errors?: { path: (string | number)[]; code: string; message: string }[]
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
const put = <T>(path: string, json?: unknown, cookie?: string) =>
  request<T>("PUT", path, json, cookie)
const post = <T>(path: string, json?: unknown, cookie?: string) =>
  request<T>("POST", path, json, cookie)

const sessionCookieFrom = (setCookie: string | null): string => {
  expect(setCookie).toBeTruthy()
  const pair = setCookie!.split(";")[0]!
  expect(pair.startsWith(`${PLATFORM_AUTH_COOKIE_NAME}=`)).toBe(true)
  return pair
}

const PASSWORD = "correct horse battery staple"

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

/** A plan row is all the save needs to see: the code exists, so the default can point at it. */
const seedPlan = async (code: string) => {
  await db.insert(plans).values({ code, name: code, metadata: {} })
}

beforeEach(async () => {
  await resetPlatformTables(db)
  await db.delete(platformSettings)
  await db.delete(plans)
})

describe("new-organization defaults (#1088)", () => {
  it("serves the code's fallback until an admin saves something", async () => {
    const { cookie } = await signInSuperAdmin()

    const res = await get<NewOrgDefaults>(
      "/platform-settings/new-org-defaults",
      cookie
    )
    expect(res.status, JSON.stringify(res.body)).toBe(200)
    expect(res.body.data).toEqual(DEFAULT_NEW_ORG_DEFAULTS)

    const [row] = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, NEW_ORG_DEFAULTS_SETTING_KEY))
    expect(row).toBeUndefined()
  })

  it("saves, reads back through the same accessor, and keeps one row across two saves", async () => {
    const { cookie, admin } = await signInSuperAdmin()
    await seedPlan("free")

    const first = await put<NewOrgDefaults>(
      "/platform-settings/new-org-defaults",
      { defaultPlanCode: "free", trialDays: 14, defaultAppMode: "inventory" },
      cookie
    )
    expect(first.status, JSON.stringify(first.body)).toBe(200)
    expect(first.body.data).toEqual({
      defaultPlanCode: "free",
      trialDays: 14,
      defaultAppMode: "inventory",
    })

    // The creation path reads this function, not the route. A saved document that does not mention
    // the default application resolves to the shipped one (#1785): absence is "no opinion", not
    // "none", and the admin's saved mode still wins over it.
    expect(await loadNewOrgDefaults(db)).toEqual({
      defaultPlanCode: "free",
      trialDays: 14,
      defaultAppMode: "inventory",
      defaultApplicationKey: DEFAULT_NEW_ORG_DEFAULTS.defaultApplicationKey,
    })

    const second = await put<NewOrgDefaults>(
      "/platform-settings/new-org-defaults",
      { defaultPlanCode: "free", trialDays: 21, defaultAppMode: null },
      cookie
    )
    expect(second.status, JSON.stringify(second.body)).toBe(200)

    const rows = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, NEW_ORG_DEFAULTS_SETTING_KEY))
    expect(rows).toHaveLength(1)
    expect(rows[0]!.value).toEqual({
      defaultPlanCode: "free",
      trialDays: 21,
      defaultAppMode: null,
    })
    expect(rows[0]!.updatedBy).toBe(admin.id)

    const reads = await get<NewOrgDefaults>(
      "/platform-settings/new-org-defaults",
      cookie
    )
    expect(reads.body.data).toEqual({
      defaultPlanCode: "free",
      trialDays: 21,
      defaultAppMode: null,
      defaultApplicationKey: DEFAULT_NEW_ORG_DEFAULTS.defaultApplicationKey,
    })

    const audits = await db
      .select()
      .from(platformAuditEvents)
      .where(
        and(
          eq(
            platformAuditEvents.action,
            PLATFORM_AUDIT_ACTIONS.NEW_ORG_DEFAULTS_UPDATED
          ),
          eq(platformAuditEvents.resourceId, NEW_ORG_DEFAULTS_SETTING_KEY)
        )
      )
    expect(audits).toHaveLength(2)
  })

  it("refuses a plan code no plan carries, and writes nothing", async () => {
    const { cookie } = await signInSuperAdmin()

    const res = await put<NewOrgDefaults>(
      "/platform-settings/new-org-defaults",
      { defaultPlanCode: "nope", trialDays: 14, defaultAppMode: null },
      cookie
    )
    expect(res.status).toBe(404)
    expect(res.body.code).toBe(Code.PLAN_NOT_FOUND)

    const rows = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, NEW_ORG_DEFAULTS_SETTING_KEY))
    expect(rows).toHaveLength(0)
  })

  it("refuses a trial length outside the bounds, naming the field", async () => {
    const { cookie } = await signInSuperAdmin()
    await seedPlan("free")

    // The bound lives in the body schema, so the validator refuses it before the service runs.
    const res = await put<NewOrgDefaults>(
      "/platform-settings/new-org-defaults",
      { defaultPlanCode: "free", trialDays: 400, defaultAppMode: null },
      cookie
    )
    expect(res.status).toBe(422)
    expect(res.body.code).toBe("VALIDATION_ERROR")
    // The validator names the field in `errors`, not in `message`.
    expect(res.body.errors?.map((issue) => issue.path.join("."))).toContain(
      "trialDays"
    )

    const rows = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, NEW_ORG_DEFAULTS_SETTING_KEY))
    expect(rows).toHaveLength(0)
  })
})
