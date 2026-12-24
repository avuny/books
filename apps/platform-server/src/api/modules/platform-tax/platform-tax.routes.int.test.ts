import { afterAll, beforeEach, describe, expect, it } from "vitest"
import { eq, inArray } from "@avuny/db"
import {
  currencies,
  organizations,
  platformRolePermissions,
  platformRoles,
  taxCodes,
  taxRates,
  timezones,
} from "@avuny/db"
import {
  PLATFORM_AUTH_COOKIE_NAME,
  PlatformAuthErrorCode as AuthCode,
  PlatformManagementErrorCode as MgmtCode,
  PlatformTaxErrorCode as Code,
  type PlatformAcceptInviteResponse,
  type PlatformAdminDto,
  type PlatformAuthSuccess,
  type PlatformInviteAdminResponse,
  type PlatformTaxCodeList,
  type PlatformTaxRateList,
} from "@avuny/contracts/platform-admin"
import { app } from "../../routes.js"
import { db } from "../../db.js"
import { resetPlatformTables } from "../../test-support/database.js"
import { syncPlatformRoles } from "../platform-role/platform-role.seed.js"
import { bootstrapPlatformAdmin } from "../platform-admin/platform-admin.bootstrap.js"
import { withFreshTotp } from "../../test-support/totp.js"

/**
 * The back-office tax view over HTTP (#1266, slice S1).
 *
 * Read only: there is no write route in this module to test, and that is the point of the slice.
 * The rows seeded here are deliberately meaningless numbers - a made-up basis point count, never a
 * real statutory rate - because no test may imply a tax figure.
 */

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

const PASSWORD = "correct horse battery staple"

const sessionCookieFrom = (setCookie: string | null): string => {
  expect(setCookie).toBeTruthy()
  const pair = setCookie!.split(";")[0]!
  expect(pair.startsWith(`${PLATFORM_AUTH_COOKIE_NAME}=`)).toBe(true)
  return pair
}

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

const signInSuperAdmin = async (): Promise<string> => {
  await syncPlatformRoles(db)
  const boot = await bootstrapPlatformAdmin(db, {
    email: "owner@avuny.dev",
    webAppUrl: "https://admin.example.com",
  })
  expect(boot.created).toBe(true)
  const { cookie } = await acceptInviteAndSignIn(
    boot.inviteUrl!.split("token=")[1]!,
    "Owner One"
  )
  return cookie
}

const roleIdByKey = async (key: string): Promise<string> => {
  const [role] = await db
    .select()
    .from(platformRoles)
    .where(eq(platformRoles.key, key))
    .limit(1)
  expect(role, `role ${key} seeded`).toBeTruthy()
  return role!.id
}

/** Support holds `read:platform-organization` and no tax key: it is the refusal case. */
const signInSupport = async (superCookie: string): Promise<string> => {
  const invite = await post<PlatformInviteAdminResponse>(
    "/platform-admins/invite",
    { email: "support@avuny.dev", roleIds: [await roleIdByKey("support")] },
    superCookie
  )
  expect(invite.status, JSON.stringify(invite.body)).toBe(201)
  const { cookie } = await acceptInviteAndSignIn(
    invite.body.data!.inviteUrl.split("token=")[1]!,
    "Sup Port"
  )
  return cookie
}

let seq = 0
/**
 * Unique per call and short enough for the 12-character org code: a base-36 timestamp plus a
 * counter. The earlier version sliced a 13-character tag to 12 and lost the random part, which
 * collided across the tests in this file.
 */
const tag = () => `${Date.now().toString(36)}${(seq++).toString(36)}`
const orgs: string[] = []

const seedOrgWithTax = async () => {
  await db.insert(currencies).values({ code: "EGP", name: "Egyptian pound" }).onConflictDoNothing()
  await db.insert(timezones).values({ name: "UTC" }).onConflictDoNothing()
  const t = tag()
  const [org] = await db
    .insert(organizations)
    .values({
      code: `t${t}`.slice(0, 12),
      name: `Tax Test ${t}`,
      defaultCurrency: "EGP",
      timezone: "UTC",
    })
    .returning()
  orgs.push(org!.id)
  const [code] = await db
    .insert(taxCodes)
    .values({
      orgId: org!.id,
      code: `TC${t}`.slice(0, 10),
      nameEn: "Synthetic test code",
      nameAr: "رمز اختبار",
      kind: "VAT",
      direction: "SALES",
      behavior: "ADDED",
      systemKey: `test-${t}`,
    })
    .returning()
  const [openRate] = await db
    .insert(taxRates)
    .values({
      orgId: org!.id,
      taxCodeId: code!.id,
      rateBps: 1234,
      effectiveFrom: "2026-01-01",
      note: "synthetic",
    })
    .returning()
  await db.insert(taxRates).values({
    orgId: org!.id,
    taxCodeId: code!.id,
    rateBps: 1111,
    effectiveFrom: "2025-01-01",
    effectiveTo: "2026-01-01",
  })
  return { orgId: org!.id, codeId: code!.id, openRateId: openRate!.id }
}

beforeEach(async () => {
  await resetPlatformTables(db)
})

afterAll(async () => {
  if (orgs.length > 0) {
    await db.delete(taxRates).where(inArray(taxRates.orgId, orgs))
    await db.delete(taxCodes).where(inArray(taxCodes.orgId, orgs))
    await db.delete(organizations).where(inArray(organizations.id, orgs))
  }
})

describe("platform tax view (#1266 S1)", () => {
  it("lists an organisation's codes with their rate counts and draft state", async () => {
    const cookie = await signInSuperAdmin()
    const { orgId } = await seedOrgWithTax()

    const res = await get<PlatformTaxCodeList>(
      `/platform-tax/organizations/${orgId}/codes`,
      cookie
    )
    expect(res.status, JSON.stringify(res.body)).toBe(200)
    const items = res.body.data!.items
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({
      status: "DRAFT",
      sourceRef: null,
      signedOffBy: null,
      signedOffAt: null,
      rateCount: 2,
    })
  })

  it("lists a code's rate history oldest first, with the open row's end date null", async () => {
    const cookie = await signInSuperAdmin()
    const { orgId, codeId } = await seedOrgWithTax()

    const res = await get<PlatformTaxRateList>(
      `/platform-tax/organizations/${orgId}/codes/${codeId}/rates`,
      cookie
    )
    expect(res.status, JSON.stringify(res.body)).toBe(200)
    const items = res.body.data!.items
    expect(items.map((r) => r.effectiveFrom)).toEqual([
      "2025-01-01",
      "2026-01-01",
    ])
    expect(items[0]!.effectiveTo).toBe("2026-01-01")
    expect(items[1]!.effectiveTo).toBeNull()
    expect(items[1]!.rateBps).toBe(1234)
  })

  it("answers 404 for an organisation that does not exist, rather than an empty list", async () => {
    const cookie = await signInSuperAdmin()
    const res = await get<PlatformTaxCodeList>(
      "/platform-tax/organizations/00000000-0000-4000-8000-000000000000/codes",
      cookie
    )
    expect(res.status).toBe(404)
    expect(res.body.code).toBe(Code.ORGANIZATION_NOT_FOUND)
  })

  it("answers 404 for a code that is not in that organisation", async () => {
    const cookie = await signInSuperAdmin()
    const { orgId } = await seedOrgWithTax()
    const res = await get<PlatformTaxRateList>(
      `/platform-tax/organizations/${orgId}/codes/00000000-0000-4000-8000-000000000000/rates`,
      cookie
    )
    expect(res.status).toBe(404)
    expect(res.body.code).toBe(Code.TAX_CODE_NOT_FOUND)
  })

  it("refuses an unauthenticated caller", async () => {
    const res = await get<PlatformTaxCodeList>(
      "/platform-tax/organizations/00000000-0000-4000-8000-000000000000/codes"
    )
    expect(res.status).toBe(401)
    expect(res.body.code).toBe(AuthCode.UNAUTHENTICATED)
  })

  it("refuses a role that does not hold read:platform-tax", async () => {
    const superCookie = await signInSuperAdmin()
    const supportCookie = await signInSupport(superCookie)
    const { orgId } = await seedOrgWithTax()

    const res = await get<PlatformTaxCodeList>(
      `/platform-tax/organizations/${orgId}/codes`,
      supportCookie
    )
    expect(res.status).toBe(403)
    expect(res.body.code).toBe(MgmtCode.PERMISSION_DENIED)
  })

  it("grants the key to super_admin and withholds it from the Viewer role (#1171 stays open)", async () => {
    await syncPlatformRoles(db)
    const held = async (key: string) => {
      const rows = await db
        .select({ permission: platformRolePermissions.permissionKey })
        .from(platformRolePermissions)
        .where(eq(platformRolePermissions.roleId, await roleIdByKey(key)))
      return rows.map((r) => r.permission)
    }
    expect(await held("super_admin")).toContain("read:platform-tax")
    // Withheld on purpose: whether a Viewer sees an organisation's tax rates is the same
    // question #1171 left with Khaled, so the registry addition must not answer it.
    expect(await held("viewer")).not.toContain("read:platform-tax")
  })
})
