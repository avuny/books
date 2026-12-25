import { beforeEach, describe, expect, it } from "vitest"
import { and, eq } from "@avuny/db"
import { planPrices, planVersions, platformAuditEvents, plans } from "@avuny/db"
import {
  PLATFORM_AUDIT_ACTIONS,
  PLATFORM_AUTH_COOKIE_NAME,
  PlatformPlanErrorCode as Code,
  type PlatformAdminDto,
  type PlatformAuthSuccess,
  type PlatformAcceptInviteResponse,
  type PlatformCatalog,
  type PlatformPlanDetail,
} from "@avuny/contracts/platform-admin"
import { syncCatalog } from "@avuny/entitlements"
import {
  ENTITLEMENT_FEATURE_CATALOG,
  ENTITLEMENT_LIMIT_CATALOG,
  ENTITLEMENT_MODULE_CATALOG,
} from "@avuny/contracts/entitlement"
import { app } from "../../routes.js"
import { db } from "../../db.js"
import { resetPlatformTables } from "../../test-support/database.js"
import { syncPlatformRoles } from "../platform-role/platform-role.seed.js"
import { bootstrapPlatformAdmin } from "../platform-admin/platform-admin.bootstrap.js"
import { withFreshTotp } from "../../test-support/totp.js"

/** A2-02 plan configurator routes over HTTP: draft, validate, publish, rollback, audit. */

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
const patch = <T>(path: string, json: unknown, cookie?: string) =>
  request<T>("PATCH", path, json, cookie)
const _put = <T>(path: string, json: unknown, cookie?: string) =>
  request<T>("PUT", path, json, cookie)
const _del = <T>(path: string, cookie?: string) =>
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
  await syncCatalog(db, {
    modules: ENTITLEMENT_MODULE_CATALOG,
    features: ENTITLEMENT_FEATURE_CATALOG,
    limits: ENTITLEMENT_LIMIT_CATALOG,
  })
})

describe("plan configurator (A2-02)", () => {
  it("drafts, validates, publishes, rolls back and audits", async () => {
    const { cookie } = await signInSuperAdmin()
    const [plan] = await db
      .insert(plans)
      .values({
        code: `cfg_${Date.now()}`,
        name: "Configurator test",
        tier: 1,
        isPublic: false,
        isPurchasable: false,
      })
      .returning()
    const base = `/platform-plans/${plan!.id}`

    const catalog = await get<PlatformCatalog>("/platform-catalog", cookie)
    expect(catalog.status).toBe(200)
    expect(Array.isArray(catalog.body.data!.modules)).toBe(true)

    const noDraft = await post(`${base}/publish`, {}, cookie)
    expect(noDraft.status).toBe(409)
    expect(noDraft.body.code).toBe(Code.NO_DRAFT)

    const drafted = await patch<PlatformPlanDetail>(
      `${base}/draft`,
      { set: [{ key: "module.inventory", value: true }], remove: [] },
      cookie
    )
    expect(drafted.status, JSON.stringify(drafted.body)).toBe(200)
    expect(drafted.body.data!.hasDraft).toBe(true)
    expect(drafted.body.data!.draft).toEqual([
      { key: "module.inventory", value: true },
    ])

    const bad = await patch(
      `${base}/draft`,
      { set: [{ key: "module.nope", value: true }], remove: [] },
      cookie
    )
    expect(bad.status).toBe(200)
    const checked = await post<{ issues: { code: string }[] }>(
      `${base}/draft/validate`,
      {},
      cookie
    )
    expect(checked.body.data!.issues.map((i) => i.code)).toEqual([
      "KEY_UNKNOWN",
    ])
    const refused = await post(`${base}/publish`, {}, cookie)
    expect(refused.status).toBe(422)
    expect(refused.body.code).toBe(Code.PLAN_INVALID)

    await patch(`${base}/draft`, { set: [], remove: ["module.nope"] }, cookie)
    const published = await post<{ version: number }>(
      `${base}/publish`,
      { reason: "first" },
      cookie
    )
    expect(published.status, JSON.stringify(published.body)).toBe(200)
    expect(published.body.data!.version).toBe(1)

    const detail = await get<PlatformPlanDetail>(base, cookie)
    expect(detail.body.data!.publishedVersion).toBe(1)
    expect(detail.body.data!.hasDraft).toBe(false)

    await patch(
      `${base}/draft`,
      { set: [{ key: "module.purchasing", value: true }], remove: [] },
      cookie
    )
    const second = await post<{ version: number }>(
      `${base}/publish`,
      {},
      cookie
    )
    expect(second.body.data!.version).toBe(2)

    const back = await post<{ version: number }>(
      `${base}/rollback`,
      { version: 1 },
      cookie
    )
    expect(back.status, JSON.stringify(back.body)).toBe(200)
    expect(back.body.data!.version).toBe(3)

    const versions = await db
      .select()
      .from(planVersions)
      .where(eq(planVersions.planId, plan!.id))
    expect(versions.map((v) => `${v.version}:${v.status}`).sort()).toEqual([
      "1:superseded",
      "2:superseded",
      "3:published",
    ])

    // Apply now needs a reason.
    await patch(
      `${base}/draft`,
      { set: [{ key: "module.sales", value: true }], remove: [] },
      cookie
    )
    const impact = await get<{
      subscribers: number
      changes: { kind: string }[]
    }>(`${base}/draft/impact`, cookie)
    expect(impact.status, JSON.stringify(impact.body)).toBe(200)
    expect(impact.body.data!.subscribers).toBe(0)
    expect(impact.body.data!.changes).toHaveLength(1)
    const noReason = await post(`${base}/publish`, { applyNow: true }, cookie)
    expect(noReason.status).toBe(422)

    for (const action of [
      PLATFORM_AUDIT_ACTIONS.PLAN_DRAFT_UPDATED,
      PLATFORM_AUDIT_ACTIONS.PLAN_PUBLISHED,
      PLATFORM_AUDIT_ACTIONS.PLAN_ROLLED_BACK,
    ]) {
      const rows = await db
        .select()
        .from(platformAuditEvents)
        .where(
          and(
            eq(platformAuditEvents.action, action),
            eq(platformAuditEvents.resourceId, plan!.id)
          )
        )
      expect(rows.length, action).toBeGreaterThan(0)
    }

    // Public plans show on the pricing preview; this test plan is hidden.
    const preview = await get<{ plans: { code: string }[]; rows: unknown[] }>(
      "/platform-plans/pricing-preview",
      cookie
    )
    expect(preview.status, JSON.stringify(preview.body)).toBe(200)
    expect(preview.body.data!.plans.map((p) => p.code)).not.toContain(
      plan!.code
    )

    const unknown = await get(
      "/platform-plans/33333333-3333-4333-8333-333333333333",
      cookie
    )
    expect(unknown.status).toBe(404)
  })

  // #1447: until the draft route could write a price, `planPrices` was only ever written by tests,
  // so a purchasable plan could not be published at all. The price rule ships as a warning
  // (`PRICE_REQUIRED_SEVERITY`) until the owner rules on hard error versus warning.
  it("writes, replaces and removes draft prices, and a missing price only warns (#1447)", async () => {
    const { cookie } = await signInSuperAdmin()
    const [plan] = await db
      .insert(plans)
      .values({
        code: `prices_${Date.now()}`,
        name: "Priced plan",
        tier: 1,
        isPublic: true,
        isPurchasable: true,
      })
      .returning()
    const base = `/platform-plans/${plan!.id}`

    // No price at all: the draft says so, and the publish is still allowed.
    await patch(
      `${base}/draft`,
      { set: [{ key: "module.inventory", value: true }], remove: [] },
      cookie
    )
    const warned = await post<{
      issues: { code: string; severity?: string }[]
    }>(`${base}/draft/validate`, {}, cookie)
    expect(warned.body.data!.issues).toEqual([
      expect.objectContaining({ code: "PRICE_REQUIRED", severity: "warning" }),
    ])
    const withoutPrice = await post<{ version: number }>(
      `${base}/publish`,
      {},
      cookie
    )
    expect(withoutPrice.status, JSON.stringify(withoutPrice.body)).toBe(200)

    // Set one price, replace its amount, add a second interval, then remove the first.
    await patch(
      `${base}/draft`,
      {
        setPrices: [
          { currency: "egp", interval: "monthly", amountMinor: 10000 },
        ],
        removePrices: [],
      },
      cookie
    )
    await patch(
      `${base}/draft`,
      {
        setPrices: [
          { currency: "EGP", interval: "monthly", amountMinor: 12000 },
          { currency: "EGP", interval: "yearly", amountMinor: 120000 },
        ],
        removePrices: [],
      },
      cookie
    )
    const removed = await patch<PlatformPlanDetail>(
      `${base}/draft`,
      { removePrices: [{ currency: "EGP", interval: "monthly" }] },
      cookie
    )
    expect(removed.status, JSON.stringify(removed.body)).toBe(200)
    // The detail has to hand the prices back (#2095): a screen that cannot read what a plan costs
    // would re-send or drop rows it never saw.
    expect(removed.body.data!.draftPrices).toEqual([
      { currency: "EGP", interval: "yearly", amountMinor: 120000 },
    ])
    expect(removed.body.data!.publishedPrices).toEqual([])

    const [draft] = await db
      .select()
      .from(planVersions)
      .where(
        and(eq(planVersions.planId, plan!.id), eq(planVersions.status, "draft"))
      )
    const draftPrices = await db
      .select()
      .from(planPrices)
      .where(eq(planPrices.planVersionId, draft!.id))
    expect(
      draftPrices.map(
        (p) => `${p.currency}:${p.interval}:${p.amountMinor}:${p.isActive}`
      )
    ).toEqual(["EGP:yearly:120000:true"])

    const published = await post<{ version: number }>(
      `${base}/publish`,
      {},
      cookie
    )
    expect(published.status, JSON.stringify(published.body)).toBe(200)
    const [current] = await db
      .select()
      .from(planVersions)
      .where(
        and(
          eq(planVersions.planId, plan!.id),
          eq(planVersions.status, "published")
        )
      )
    const livePrices = await db
      .select()
      .from(planPrices)
      .where(eq(planPrices.planVersionId, current!.id))
    expect(
      livePrices.map(
        (p) => `${p.currency}:${p.interval}:${p.amountMinor}:${p.isActive}`
      )
    ).toEqual(["EGP:yearly:120000:true"])
    // And the published version reads back through the same detail (#2095).
    const publishedDetail = await get<PlatformPlanDetail>(base, cookie)
    expect(publishedDetail.body.data!.publishedPrices).toEqual([
      { currency: "EGP", interval: "yearly", amountMinor: 120000 },
    ])
  })

  it("needs a signed-in admin", async () => {
    const anon = await get("/platform-plans")
    expect(anon.status).toBe(401)
    const { cookie } = await signInSuperAdmin()
    expect((await get("/platform-plans", cookie)).status).toBe(200)
  })
})
