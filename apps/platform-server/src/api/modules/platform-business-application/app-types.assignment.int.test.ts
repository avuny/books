import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { eq, inArray } from "@avuny/db"
import {
  appTypes,
  businessApplications,
  businessApplicationVersions,
  currencies,
  organizationBusinessApplications,
  organizations,
  timezones,
} from "@avuny/db"
import {
  PLATFORM_AUTH_COOKIE_NAME,
  PlatformBusinessApplicationErrorCode as Code,
  type PlatformAcceptInviteResponse,
  type PlatformAuthSuccess,
} from "@avuny/contracts/platform-admin"
import { app } from "../../routes.js"
import { db } from "../../db.js"
import { resetPlatformTables } from "../../test-support/database.js"
import { syncPlatformRoles } from "../platform-role/platform-role.seed.js"
import { bootstrapPlatformAdmin } from "../platform-admin/platform-admin.bootstrap.js"
import { withFreshTotp } from "../../test-support/totp.js"

/**
 * #1772: the type constrains which application an organisation may be given.
 *
 * Two things had no test before this file. The refusal itself - refused in both directions, allowed
 * when either side is unclassified - and the HTTP status it comes out as. The code was returned but
 * had no entry in the route's error map, so the admin app received a 500 whose body named a domain
 * code: a refusal the caller is told to retry. `handleResult`'s unmapped-code guard makes that fail
 * loudly in a test build, which is why the route case below is the one that would have caught it.
 */
interface ApiBody<T> {
  success: boolean
  data?: T
  code?: string
  message?: string
}

const PASSWORD = "correct horse battery staple"
const tag = Date.now().toString(36)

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

const sessionCookieFrom = (setCookie: string | null): string => {
  expect(setCookie).toBeTruthy()
  const pair = setCookie!.split(";")[0]!
  expect(pair.startsWith(`${PLATFORM_AUTH_COOKIE_NAME}=`)).toBe(true)
  return pair
}

/** Seeds the platform roles, bootstraps the first super admin and signs them in. */
const signInSuperAdmin = async (): Promise<string> => {
  await syncPlatformRoles(db)
  const boot = await bootstrapPlatformAdmin(db, {
    email: `types-${tag}@avuny.dev`,
    webAppUrl: "https://admin.example.com",
  })
  expect(boot.created).toBe(true)
  const accept = await request<PlatformAcceptInviteResponse>(
    "POST",
    "/platform-auth/invites/accept",
    {
      token: boot.inviteUrl!.split("token=")[1]!,
      name: "Types Admin",
      password: PASSWORD,
    }
  )
  expect(accept.status, JSON.stringify(accept.body)).toBe(200)
  const { enrollmentTicket, totpSecret } = accept.body.data!
  const enroll = await withFreshTotp(
    (code) =>
      request<PlatformAuthSuccess>(
        "POST",
        "/platform-auth/invites/enroll-totp",
        {
          enrollmentTicket,
          code,
        }
      ),
    totpSecret
  )
  expect(enroll.status, JSON.stringify(enroll.body)).toBe(200)
  return sessionCookieFrom(enroll.setCookie)
}

const mkType = async (suffix: string) => {
  // Unique per call, not per run: the file signs in again in every beforeEach, and an app type is
  // never deleted (organizations created here keep pointing at one), so a key built from the run's
  // tag alone collides on the second test (#1772).
  const unique = Math.random().toString(36).slice(2, 10)
  const [row] = await db
    .insert(appTypes)
    .values({
      key: `it-type-${suffix}-${unique}`,
      nameEn: `IT type ${suffix}`,
      nameAr: `IT type ${suffix}`,
    })
    .returning({ id: appTypes.id })
  return row!.id
}

const mkApp = async (suffix: string, appTypeId: string | null) => {
  const [appRow] = await db
    .insert(businessApplications)
    .values({
      key: `it-app-${suffix}-${tag}`,
      labelEn: `IT app ${suffix}`,
      labelAr: `IT app ${suffix}`,
      descriptionEn: "fixture",
      descriptionAr: "fixture",
      icon: "box",
      status: "active",
      appTypeId,
    })
    .returning({ id: businessApplications.id })
  const [version] = await db
    .insert(businessApplicationVersions)
    .values({
      applicationId: appRow!.id,
      versionNumber: 1,
      status: "published",
    })
    .returning({ id: businessApplicationVersions.id })
  return { appId: appRow!.id, versionId: version!.id }
}

const mkOrg = async (suffix: string, appTypeId: string | null) => {
  const [org] = await db
    .insert(organizations)
    .values({
      code: `ats${suffix}${tag}`,
      name: `App type assignment ${suffix} ${tag}`,
      defaultCurrency: "EGP",
      timezone: "UTC",
      appTypeId,
    })
    .returning({ id: organizations.id })
  return org!.id
}

let cookie = ""
let typeA = ""
let typeB = ""
let appA: { appId: string; versionId: string }
let appB: { appId: string; versionId: string }
let appUntyped: { appId: string; versionId: string }
const orgIds: string[] = []
const appIds: string[] = []

const assignPath = (orgId: string, applicationId: string) =>
  `/platform-organizations/${orgId}/business-applications/${applicationId}`

beforeEach(async () => {
  await resetPlatformTables(db)
  await db
    .insert(currencies)
    .values({ code: "EGP", name: "Egyptian pound" })
    .onConflictDoNothing()
  await db.insert(timezones).values({ name: "UTC" }).onConflictDoNothing()
  cookie = await signInSuperAdmin()
  typeA = await mkType("a")
  typeB = await mkType("b")
  appA = await mkApp("a", typeA)
  appB = await mkApp("b", typeB)
  appUntyped = await mkApp("untyped", null)
  appIds.push(appA.appId, appB.appId, appUntyped.appId)
})

afterEach(async () => {
  if (orgIds.length) {
    await db
      .delete(organizationBusinessApplications)
      .where(inArray(organizationBusinessApplications.organizationId, orgIds))
    await db.delete(organizations).where(inArray(organizations.id, orgIds))
    orgIds.length = 0
  }
  if (appIds.length) {
    await db
      .delete(businessApplicationVersions)
      .where(inArray(businessApplicationVersions.applicationId, appIds))
    await db
      .delete(businessApplications)
      .where(inArray(businessApplications.id, appIds))
    appIds.length = 0
  }
  // App types stay: organizations created by other files may point at one, and the key is unique to
  // this run, so nothing else can collide with it.
})

describe("an application of another app type", () => {
  it("is refused in both directions with the code and a 409", async () => {
    const typedA = await mkOrg("a", typeA)
    const typedB = await mkOrg("b", typeB)
    orgIds.push(typedA, typedB)

    const oneWay = await request(
      "PUT",
      assignPath(typedA, appB.appId),
      { versionId: appB.versionId },
      cookie
    )
    expect(
      oneWay.status,
      "a refusal the admin can act on, not a 500 that tells them to retry"
    ).toBe(409)
    expect(oneWay.body.code).toBe(Code.APPLICATION_TYPE_MISMATCH)

    const otherWay = await request(
      "PUT",
      assignPath(typedB, appA.appId),
      { versionId: appA.versionId },
      cookie
    )
    expect(otherWay.status).toBe(409)
    expect(otherWay.body.code).toBe(Code.APPLICATION_TYPE_MISMATCH)
  })

  it("is accepted when it belongs to the organisation's own type", async () => {
    const typedA = await mkOrg("same", typeA)
    orgIds.push(typedA)

    const ok = await request(
      "PUT",
      assignPath(typedA, appA.appId),
      { versionId: appA.versionId },
      cookie
    )
    expect(ok.status, JSON.stringify(ok.body)).toBe(200)
  })

  it("is allowed when the organisation is unclassified, and the assignment classifies it from the application (#2022)", async () => {
    const untyped = await mkOrg("untyped", null)
    orgIds.push(untyped)

    const ok = await request(
      "PUT",
      assignPath(untyped, appA.appId),
      { versionId: appA.versionId },
      cookie
    )
    expect(ok.status, JSON.stringify(ok.body)).toBe(200)

    const [org] = await db
      .select({ appTypeId: organizations.appTypeId })
      .from(organizations)
      .where(eq(organizations.id, untyped))
    // This assertion used to pin the opposite: an admin assignment left an unclassified
    // organisation null, on the reading that creation and the backfill were the only writers that
    // adopt a type. That reading left an organisation holding an application and no type - the
    // state the type-change refusal exists to prevent - and #2022 closed it at the last writer
    // rather than leaving one path able to produce it. The rule is the same everywhere now: fill a
    // null from the application the organisation is given, and only when that application has a
    // type. An organisation that is already classified keeps its classification.
    expect(
      org!.appTypeId,
      "every writer adopts the application's type onto an unclassified organisation (#2022)"
    ).toBe(typeA)
  })

  it("is allowed when the application is unclassified", async () => {
    const typedA = await mkOrg("nullapp", typeA)
    orgIds.push(typedA)

    const ok = await request(
      "PUT",
      assignPath(typedA, appUntyped.appId),
      { versionId: appUntyped.versionId },
      cookie
    )
    expect(
      ok.status,
      "null on the application side means not classified yet, and the type does not gate the product"
    ).toBe(200)
  })
})
