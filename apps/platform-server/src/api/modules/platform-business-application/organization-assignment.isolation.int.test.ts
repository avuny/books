import crypto from "node:crypto"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { eq, inArray } from "@avuny/db"
import {
  businessApplications,
  businessApplicationVersions,
  currencies,
  organizationBusinessApplications,
  organizationEntitlements,
  organizationFeatures,
  organizationModules,
  organizationUsageCounters,
  organizations,
  platformAdmins,
  sessions,
  timezones,
  users,
  type PlatformAdmin,
} from "@avuny/db"
import {
  PLATFORM_AUTH_COOKIE_NAME,
  PlatformAuthErrorCode as AuthCode,
} from "@avuny/contracts/platform-admin"
import { app } from "../../routes.js"
import { db } from "../../db.js"
import {
  removeOrganizationAssignment,
  setOrganizationAssignment,
  setOrganizationPrimary,
} from "./organization-assignment.service.js"

/**
 * Issue #734 acceptance gaps 4, 7 and 8.
 * - Removing or upgrading an assignment touches only assignment rows: the
 *   organization row, its entitlement snapshot, modules, features and usage
 *   counters stay exactly as they were (inclusion, entitlement and RBAC are
 *   separate, BA-D4).
 * - The assignment routes accept a platform session only. A live tenant session
 *   is rejected before any service code runs, whichever slot it arrives in: the
 *   tenant refresh cookie, the platform cookie, or a bearer token.
 */
const ctx = { ipAddress: "127.0.0.1" } as never
const tag = Date.now().toString(36)
let admin: PlatformAdmin
let orgId = ""
let appId = ""
let appId2 = ""
let v1 = ""
let v2 = ""
let w1 = ""

const mkVersion = async (
  applicationId: string,
  versionNumber: number
): Promise<string> =>
  (
    await db
      .insert(businessApplicationVersions)
      .values({ applicationId, status: "published", versionNumber })
      .returning()
  )[0]!.id

const mkApp = async (name: string) =>
  (
    await db
      .insert(businessApplications)
      .values({
        key: `oai-${name}-${tag}`,
        labelEn: name,
        labelAr: name,
        descriptionEn: name,
        descriptionAr: name,
        icon: "app",
      })
      .returning()
  )[0]!.id

/** Everything outside the assignment table that an assignment must not change. */
const snapshot = async () => {
  const [org] = await db
    .select()
    .from(organizations)
    .where(eq(organizations.id, orgId))
  const strip = <T extends { id: string }>(rows: T[]) =>
    rows.sort((a, b) => a.id.localeCompare(b.id))
  return JSON.stringify({
    org,
    entitlements: strip(
      await db
        .select()
        .from(organizationEntitlements)
        .where(eq(organizationEntitlements.orgId, orgId))
    ),
    modules: strip(
      await db
        .select()
        .from(organizationModules)
        .where(eq(organizationModules.orgId, orgId))
    ),
    features: strip(
      await db
        .select()
        .from(organizationFeatures)
        .where(eq(organizationFeatures.orgId, orgId))
    ),
    counters: strip(
      await db
        .select()
        .from(organizationUsageCounters)
        .where(eq(organizationUsageCounters.orgId, orgId))
    ),
  })
}

beforeAll(async () => {
  await db
    .insert(currencies)
    .values({ code: "EGP", name: "Egyptian pound" })
    .onConflictDoNothing()
  await db.insert(timezones).values({ name: "UTC" }).onConflictDoNothing()
  const [org] = await db
    .insert(organizations)
    .values({
      code: `oai${tag}`,
      name: `Isolation ${tag}`,
      defaultCurrency: "EGP",
      timezone: "UTC",
    })
    .returning()
  orgId = org!.id
  const [a] = await db
    .insert(platformAdmins)
    .values({
      email: `oai-${tag}@avuny.dev`,
      name: "Isolation Admin",
      passwordHash: "x",
    })
    .returning()
  admin = a!
  appId = await mkApp("one")
  appId2 = await mkApp("two")
  v1 = await mkVersion(appId, 1)
  v2 = await mkVersion(appId, 2)
  w1 = await mkVersion(appId2, 1)
  await db.insert(organizationEntitlements).values({
    orgId,
    // The stored snapshot shape (recompute.ts `toStored`), not flat keys.
    resolved: {
      modules: { "module.sales": { state: "enabled" } },
      features: {},
      featureStates: {},
      limits: { "limit.users": 5 },
      accessState: "full",
    },
  })
  await db
    .insert(organizationModules)
    .values({ orgId, moduleKey: "module.sales", enabled: true })
  await db
    .insert(organizationFeatures)
    .values({ orgId, featureKey: "feature.test", enabled: true })
  await db
    .insert(organizationUsageCounters)
    .values({ orgId, key: "limit.users", period: "", used: 3 })
})

afterAll(async () => {
  await db
    .delete(organizationBusinessApplications)
    .where(eq(organizationBusinessApplications.organizationId, orgId))
  await db.delete(organizations).where(eq(organizations.id, orgId))
  await db
    .delete(businessApplications)
    .where(inArray(businessApplications.id, [appId, appId2]))
})

describe("assignment changes leave business data and entitlements alone", () => {
  it("assign, upgrade, change primary and remove keep the organization, entitlements, modules, features and counters unchanged", async () => {
    const before = await snapshot()

    const first = await setOrganizationAssignment(
      db,
      admin,
      orgId,
      appId,
      { versionId: v1 },
      ctx
    )
    expect(first.success).toBe(true)
    expect(await snapshot()).toBe(before)

    const upgraded = await setOrganizationAssignment(
      db,
      admin,
      orgId,
      appId,
      { versionId: v2 },
      ctx
    )
    expect(upgraded.success && upgraded.data.assignment.pinnedVersionId).toBe(
      v2
    )
    expect(await snapshot()).toBe(before)

    const second = await setOrganizationAssignment(
      db,
      admin,
      orgId,
      appId2,
      { versionId: w1 },
      ctx
    )
    expect(second.success).toBe(true)
    const moved = await setOrganizationPrimary(db, admin, orgId, appId2, ctx)
    expect(moved.success).toBe(true)
    expect(await snapshot()).toBe(before)

    const removed = await removeOrganizationAssignment(
      db,
      admin,
      orgId,
      appId,
      ctx
    )
    expect(removed.success && removed.data.assignment.status).toBe("removed")
    expect(await snapshot()).toBe(before)
  })
})

describe("assignment routes reject a live tenant session", () => {
  const base = `/api/platform-organizations/00000000-0000-4000-8000-000000000000/business-applications`
  const appPath = `${base}/00000000-0000-4000-8000-000000000001`
  const routes: Array<[string, string, unknown?]> = [
    ["GET", base],
    ["PUT", appPath, {}],
    ["DELETE", appPath],
    ["POST", `${appPath}/primary`, {}],
    ["POST", `${appPath}/rollback`, {}],
  ]

  // A real tenant session, minted the way the tenant app mints one (D3, D4): an
  // opaque 32-byte refresh token, stored as its SHA-256 hash, tied to a live user
  // and a live session row. The tenant API would accept this session. The
  // platform app must not, whichever slot the same token arrives in.
  let tenantToken = ""
  let tenantUserId = ""
  let tenantSessionId = ""
  let credentials: Array<Record<string, string>> = []

  beforeAll(async () => {
    const [user] = await db
      .insert(users)
      .values({ name: `tenant ${tag}`, passwordHash: "x" })
      .returning()
    tenantUserId = user!.id
    tenantToken = crypto.randomBytes(32).toString("base64url")
    const [session] = await db
      .insert(sessions)
      .values({
        userId: tenantUserId,
        refreshTokenHash: crypto
          .createHash("sha256")
          .update(tenantToken)
          .digest("hex"),
        platform: "web",
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      })
      .returning()
    tenantSessionId = session!.id
    credentials = [
      // The tenant refresh cookie, exactly as the tenant app sets it.
      { cookie: `refresh_token=${tenantToken}` },
      // The same live token in the platform cookie slot: a genuine tenant
      // credential the platform store cannot resolve, because it keeps its own
      // sessions table and its own secrets (PLATFORM-ADMIN-SPEC 2.4).
      { cookie: `${PLATFORM_AUTH_COOKIE_NAME}=${tenantToken}` },
      // And as a bearer: the tenant app sends its access token this way, and the
      // platform app never reads Authorization at all.
      { authorization: `Bearer ${tenantToken}` },
    ]
  })

  afterAll(async () => {
    if (tenantSessionId)
      await db.delete(sessions).where(eq(sessions.id, tenantSessionId))
    if (tenantUserId) await db.delete(users).where(eq(users.id, tenantUserId))
  })

  for (const [method, path, json] of routes) {
    it(`${method} ${path.replace(/[0-9a-f-]{36}/g, ":id")} returns 401 for every tenant credential`, async () => {
      for (const headers of credentials) {
        const res = await app.request(path, {
          method,
          headers: {
            ...headers,
            ...(json !== undefined
              ? { "content-type": "application/json" }
              : {}),
          },
          body: json === undefined ? undefined : JSON.stringify(json),
        })
        expect(res.status).toBe(401)
        const body = (await res.json()) as { code?: string }
        expect(body.code).toBe(AuthCode.UNAUTHENTICATED)
      }
    })
  }
})
