import { beforeEach, describe, expect, it } from "vitest"
import { and, eq } from "@avuny/db"
import { moduleOverrides, platformAuditEvents } from "@avuny/db"
import { MODULES } from "@avuny/contracts/modules"
import {
  PLATFORM_AUDIT_ACTIONS,
  PLATFORM_AUTH_COOKIE_NAME,
  PlatformModuleOverrideErrorCode as Code,
  type PlatformAcceptInviteResponse,
  type PlatformAdminDto,
  type PlatformAuthSuccess,
  type PlatformModuleOverrides,
  type PlatformRegistryView,
} from "@avuny/contracts/platform-admin"
import { app } from "../../routes.js"
import { db } from "../../db.js"
import { resetPlatformTables } from "../../test-support/database.js"
import { syncPlatformRoles } from "../platform-role/platform-role.seed.js"
import { bootstrapPlatformAdmin } from "../platform-admin/platform-admin.bootstrap.js"
import { withFreshTotp } from "../../test-support/totp.js"

/** A3-02 follow-up: module display-name and description overrides over HTTP. */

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

const MODULE = Object.keys(MODULES)[0]!

const empty = {
  nameEn: null,
  nameAr: null,
  descriptionEn: null,
  descriptionAr: null,
}

beforeEach(async () => {
  await resetPlatformTables(db)
  await db.delete(moduleOverrides)
})

describe("module overrides (A3-02 follow-up)", () => {
  it("sets, lists, replaces, removes and audits an override", async () => {
    const { cookie } = await signInSuperAdmin()

    const set = await put(
      "/platform-module-overrides",
      {
        module: MODULE,
        ...empty,
        nameEn: "Products",
        descriptionEn: "Stocked goods",
      },
      cookie
    )
    expect(set.status, JSON.stringify(set.body)).toBe(200)

    const list = await get<PlatformModuleOverrides>(
      "/platform-module-overrides",
      cookie
    )
    const mine = list.body.data!.overrides.find((o) => o.module === MODULE)
    expect(mine?.nameEn).toBe("Products")
    expect(mine?.descriptionEn).toBe("Stocked goods")
    expect(mine?.stale).toBe(false)

    // The registry view resolves the override over the registry value.
    const view = await get<PlatformRegistryView>("/platform-registry", cookie)
    const module = view.body.data!.modules.find((m) => m.key === MODULE)!
    expect(module.name.en).toBe("Products")
    expect(module.description.en).toBe("Stocked goods")
    expect(module.overridden).toEqual({ name: true, description: true })

    const again = await put(
      "/platform-module-overrides",
      { module: MODULE, ...empty, nameAr: "منتجات" },
      cookie
    )
    expect(again.status).toBe(200)
    const list2 = await get<PlatformModuleOverrides>(
      "/platform-module-overrides",
      cookie
    )
    const rows = list2.body.data!.overrides.filter((o) => o.module === MODULE)
    expect(rows).toHaveLength(1)
    expect(rows[0]!.nameEn).toBeNull()
    expect(rows[0]!.nameAr).toBe("منتجات")

    // Removing restores the registry value.
    const gone = await del(`/platform-module-overrides/${MODULE}`, cookie)
    expect(gone.status).toBe(200)
    const after = await get<PlatformRegistryView>("/platform-registry", cookie)
    const restored = after.body.data!.modules.find((m) => m.key === MODULE)!
    expect(restored.overridden).toEqual({ name: false, description: false })

    const missing = await del(`/platform-module-overrides/${MODULE}`, cookie)
    expect(missing.status).toBe(404)
    expect(missing.body.code).toBe(Code.OVERRIDE_NOT_FOUND)

    const audit = await db
      .select({ action: platformAuditEvents.action })
      .from(platformAuditEvents)
      .where(
        and(
          eq(platformAuditEvents.resource, "platform-module-override"),
          eq(platformAuditEvents.resourceId, MODULE)
        )
      )
    const actions = audit.map((a) => a.action)
    expect(actions).toContain(PLATFORM_AUDIT_ACTIONS.MODULE_OVERRIDE_SET)
    expect(actions).toContain(PLATFORM_AUDIT_ACTIONS.MODULE_OVERRIDE_REMOVED)
  })

  it("rejects a key the registry does not have", async () => {
    const { cookie } = await signInSuperAdmin()
    const res = await put(
      "/platform-module-overrides",
      { module: "not-a-real-module", ...empty, nameEn: "Nope" },
      cookie
    )
    expect(res.status).toBe(422)
    expect(res.body.code).toBe(Code.UNKNOWN_MODULE)
  })

  it("an all-empty override removes the stored row", async () => {
    const { cookie } = await signInSuperAdmin()
    await put(
      "/platform-module-overrides",
      { module: MODULE, ...empty, nameEn: "Products" },
      cookie
    )
    const res = await put(
      "/platform-module-overrides",
      { module: MODULE, ...empty },
      cookie
    )
    expect(res.status).toBe(200)
    const list = await get<PlatformModuleOverrides>(
      "/platform-module-overrides",
      cookie
    )
    expect(
      list.body.data!.overrides.find((o) => o.module === MODULE)
    ).toBeUndefined()
  })
  it("dual-writes translation maps, refuses disagreement and disabled locales, clears one locale only (#2073)", async () => {
    const { cookie } = await signInSuperAdmin()

    // Legacy-only write dual-writes the map.
    const legacy = await put(
      "/platform-module-overrides",
      { module: MODULE, ...empty, nameEn: "Products", nameAr: "منتجات" },
      cookie
    )
    expect(legacy.status, JSON.stringify(legacy.body)).toBe(200)
    let list = await get<PlatformModuleOverrides>(
      "/platform-module-overrides",
      cookie
    )
    let mine = list.body.data!.overrides.find((o) => o.module === MODULE)!
    expect(mine.nameTranslations).toEqual({ ar: "منتجات" })

    // Map-only write dual-writes the legacy column.
    const mapped = await put(
      "/platform-module-overrides",
      {
        module: MODULE,
        ...empty,
        nameTranslations: { en: "Goods", ar: "بضاعة" },
      },
      cookie
    )
    expect(mapped.status, JSON.stringify(mapped.body)).toBe(200)
    list = await get<PlatformModuleOverrides>("/platform-module-overrides", cookie)
    mine = list.body.data!.overrides.find((o) => o.module === MODULE)!
    expect(mine.nameEn).toBe("Goods")
    expect(mine.nameAr).toBe("بضاعة")
    expect(mine.nameTranslations).toEqual({ ar: "بضاعة" })

    // Disagreement is refused and nothing is written.
    const clash = await put(
      "/platform-module-overrides",
      {
        module: MODULE,
        ...empty,
        nameAr: "أخرى",
        nameTranslations: { ar: "بضاعة" },
      },
      cookie
    )
    expect(clash.status).toBe(422)
    expect(clash.body.code).toBe("TRANSLATION_VALUE_INVALID")

    // A disabled locale is refused and the stored map is preserved.
    const disabled = await put(
      "/platform-module-overrides",
      { module: MODULE, ...empty, nameTranslations: { fr: "Produits" } },
      cookie
    )
    expect(disabled.status).toBe(422)
    expect(disabled.body.code).toBe("TRANSLATION_LOCALE_UNSUPPORTED")
    list = await get<PlatformModuleOverrides>("/platform-module-overrides", cookie)
    mine = list.body.data!.overrides.find((o) => o.module === MODULE)!
    expect(mine.nameTranslations).toEqual({ ar: "بضاعة" })

    // Clearing Arabic removes only its key; the English base stays.
    const cleared = await put(
      "/platform-module-overrides",
      { module: MODULE, ...empty, nameEn: "Goods", nameTranslations: {} },
      cookie
    )
    expect(cleared.status, JSON.stringify(cleared.body)).toBe(200)
    list = await get<PlatformModuleOverrides>("/platform-module-overrides", cookie)
    mine = list.body.data!.overrides.find((o) => o.module === MODULE)!
    expect(mine.nameEn).toBe("Goods")
    expect(mine.nameAr).toBeNull()
    expect(mine.nameTranslations).toEqual({})
  })

})
