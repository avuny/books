import { beforeEach, describe, expect, it } from "vitest"
import { and, eq } from "@avuny/db"
import { platformAuditEvents, sidebarOverrides } from "@avuny/db"
import {
  PLATFORM_AUDIT_ACTIONS,
  PLATFORM_AUTH_COOKIE_NAME,
  PlatformSidebarOverrideErrorCode as Code,
  type PlatformAdminDto,
  type PlatformAuthSuccess,
  type PlatformAcceptInviteResponse,
  type PlatformSidebarOverrides,
} from "@avuny/contracts/platform-admin"
import { app } from "../../routes.js"
import { db } from "../../db.js"
import { resetPlatformTables } from "../../test-support/database.js"
import { syncPlatformRoles } from "../platform-role/platform-role.seed.js"
import { bootstrapPlatformAdmin } from "../platform-admin/platform-admin.bootstrap.js"
import { withFreshTotp } from "../../test-support/totp.js"

/** A3-02 sidebar override editor over HTTP. */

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
const put = <T>(path: string, json: unknown, cookie?: string) =>
  request<T>("PUT", path, json, cookie)
const del = <T>(path: string, cookie?: string) =>
  request<T>("DELETE", path, undefined, cookie)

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
  await db.delete(sidebarOverrides)
})

const empty = {
  labelEn: null,
  labelAr: null,
  icon: null,
  sortOrder: null,
  hidden: null,
}

describe("sidebar overrides (A3-02)", () => {
  it("sets, lists, replaces, removes and audits an override", async () => {
    const { cookie } = await signInSuperAdmin()
    const name = "item"

    const set = await put(
      "/platform-sidebar-overrides",
      { kind: "option", name, ...empty, labelEn: "Products", hidden: false },
      cookie
    )
    expect(set.status, JSON.stringify(set.body)).toBe(200)

    const list = await get<PlatformSidebarOverrides>(
      "/platform-sidebar-overrides",
      cookie
    )
    const mine = list.body.data!.overrides.find((o) => o.name === name)
    expect(mine?.labelEn).toBe("Products")
    expect(mine?.stale).toBe(false)

    const again = await put(
      "/platform-sidebar-overrides",
      { kind: "option", name, ...empty, icon: "Box" },
      cookie
    )
    expect(again.status).toBe(200)
    const list2 = await get<PlatformSidebarOverrides>(
      "/platform-sidebar-overrides",
      cookie
    )
    const rows = list2.body.data!.overrides.filter((o) => o.name === name)
    expect(rows).toHaveLength(1)
    expect(rows[0]!.labelEn).toBeNull()
    expect(rows[0]!.icon).toBe("Box")

    const gone = await del(`/platform-sidebar-overrides/option/${name}`, cookie)
    expect(gone.status).toBe(200)
    const missing = await del(
      `/platform-sidebar-overrides/option/${name}`,
      cookie
    )
    expect(missing.status).toBe(404)
    expect(missing.body.code).toBe(Code.OVERRIDE_NOT_FOUND)

    const audit = await db
      .select({ action: platformAuditEvents.action })
      .from(platformAuditEvents)
      .where(
        and(
          eq(platformAuditEvents.resource, "platform-sidebar-override"),
          eq(platformAuditEvents.resourceId, `option:${name}`)
        )
      )
    const actions = audit.map((a) => a.action)
    expect(actions).toContain(PLATFORM_AUDIT_ACTIONS.SIDEBAR_OVERRIDE_SET)
    expect(actions).toContain(PLATFORM_AUDIT_ACTIONS.SIDEBAR_OVERRIDE_REMOVED)
  })

  it("rejects a key the registry does not have", async () => {
    const { cookie } = await signInSuperAdmin()
    const res = await put(
      "/platform-sidebar-overrides",
      { kind: "option", name: "not-a-real-key", ...empty, hidden: true },
      cookie
    )
    expect(res.status).toBe(422)
    expect(res.body.code).toBe(Code.UNKNOWN_KEY)
  })

  it("an all-empty override removes the stored row", async () => {
    const { cookie } = await signInSuperAdmin()
    await put(
      "/platform-sidebar-overrides",
      { kind: "option", name: "item", ...empty, hidden: true },
      cookie
    )
    const res = await put(
      "/platform-sidebar-overrides",
      { kind: "option", name: "item", ...empty },
      cookie
    )
    expect(res.status).toBe(200)
    const list = await get<PlatformSidebarOverrides>(
      "/platform-sidebar-overrides",
      cookie
    )
    expect(
      list.body.data!.overrides.find((o) => o.name === "item")
    ).toBeUndefined()
  })
  it("dual-writes the label map and refuses disagreement (#2073)", async () => {
    const { cookie } = await signInSuperAdmin()

    const mapped = await put(
      "/platform-sidebar-overrides",
      {
        kind: "option",
        name: "item",
        ...empty,
        labelTranslations: { en: "Products", ar: "منتجات" },
      },
      cookie
    )
    expect(mapped.status, JSON.stringify(mapped.body)).toBe(200)
    const list = await get<PlatformSidebarOverrides>(
      "/platform-sidebar-overrides",
      cookie
    )
    const mine = list.body.data!.overrides.find((o) => o.name === "item")!
    expect(mine.labelEn).toBe("Products")
    expect(mine.labelAr).toBe("منتجات")
    expect(mine.labelTranslations).toEqual({ ar: "منتجات" })

    const clash = await put(
      "/platform-sidebar-overrides",
      {
        kind: "option",
        name: "item",
        ...empty,
        labelAr: "أخرى",
        labelTranslations: { ar: "منتجات" },
      },
      cookie
    )
    expect(clash.status).toBe(422)
    expect(clash.body.code).toBe("TRANSLATION_VALUE_INVALID")
  })

})
