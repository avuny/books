import { beforeEach, describe, expect, it } from "vitest"
import { and, eq } from "@avuny/db"
import {
  planMarketing,
  planVersions,
  plans,
  platformAuditEvents,
} from "@avuny/db"
import {
  PLATFORM_AUDIT_ACTIONS,
  PLATFORM_AUTH_COOKIE_NAME,
  PLAN_MARKETING_BULLETS_MAX,
  PLAN_MARKETING_DEFAULTS,
  PlatformPlanErrorCode as Code,
  type PlanMarketingDto,
  type PlatformAcceptInviteResponse,
  type PlatformAdminDto,
  type PlatformAuthSuccess,
} from "@avuny/contracts/platform-admin"
import { createDraft } from "@avuny/entitlements"
import { app } from "../../routes.js"
import { db } from "../../db.js"
import { resetPlatformTables } from "../../test-support/database.js"
import { syncPlatformRoles } from "../platform-role/platform-role.seed.js"
import { bootstrapPlatformAdmin } from "../platform-admin/platform-admin.bootstrap.js"
import { withFreshTotp } from "../../test-support/totp.js"

/** Plan marketing routes (A8-02, landing spec 3.2) over HTTP. */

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
const put = <T>(path: string, json: unknown, cookie?: string) =>
  request<T>("PUT", path, json, cookie)

const PASSWORD = "correct horse battery staple"

const signInSuperAdmin = async (): Promise<{
  cookie: string
  admin: PlatformAdminDto
}> => {
  await syncPlatformRoles(db)
  const boot = await bootstrapPlatformAdmin(db, {
    email: "owner@avuny.dev",
    webAppUrl: "https://admin.example.com",
  })
  const accept = await request<PlatformAcceptInviteResponse>(
    "POST",
    "/platform-auth/invites/accept",
    {
      token: boot.inviteUrl!.split("token=")[1]!,
      name: "Owner One",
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
        { enrollmentTicket, code }
      ),
    totpSecret
  )
  expect(enroll.status, JSON.stringify(enroll.body)).toBe(200)
  const cookie = enroll.setCookie!.split(";")[0]!
  expect(cookie.startsWith(`${PLATFORM_AUTH_COOKIE_NAME}=`)).toBe(true)
  return { cookie, admin: enroll.body.data!.admin }
}

const seedPlan = async () => {
  const [plan] = await db
    .insert(plans)
    .values({
      code: `mkt_${Date.now()}`,
      name: "Marketing test",
      tier: 1,
      isPublic: false,
      isPurchasable: false,
    })
    .returning()
  const [published] = await db
    .insert(planVersions)
    .values({
      planId: plan!.id,
      version: 1,
      status: "published",
      publishedAt: new Date(),
    })
    .returning()
  return { planId: plan!.id, publishedId: published!.id }
}

beforeEach(async () => {
  await resetPlatformTables(db)
})

describe("plan marketing routes (A8-02)", () => {
  it("reads the published marketing of a plan that has no draft", async () => {
    const { cookie } = await signInSuperAdmin()
    const { planId, publishedId } = await seedPlan()
    await db.insert(planMarketing).values({
      planVersionId: publishedId,
      tagline: { en: "For growing teams" },
      badge: { en: "Most popular" },
      isHighlighted: true,
      ctaLabel: { en: "Start" },
      ctaTarget: "/sign-up",
      bullets: ["module.inventory"],
    })

    const res = await get<PlanMarketingDto>(
      `/platform-plan-marketing/${planId}`,
      cookie
    )
    expect(res.status, JSON.stringify(res.body)).toBe(200)
    expect(res.body.data!.version).toBe(1)
    expect(res.body.data!.marketing.tagline).toEqual({
      en: "For growing teams",
    })
    expect(res.body.data!.marketing.bullets).toEqual(["module.inventory"])
    expect(res.body.data!.updatedAt).not.toBeNull()
  })

  it("returns the blank shape, not a 404, when the plan has no marketing row", async () => {
    const { cookie } = await signInSuperAdmin()
    const { planId } = await seedPlan()

    const res = await get<PlanMarketingDto>(
      `/platform-plan-marketing/${planId}`,
      cookie
    )
    expect(res.status).toBe(200)
    expect(res.body.data!.marketing).toEqual(PLAN_MARKETING_DEFAULTS)
    expect(res.body.data!.updatedAt).toBeNull()
  })

  it("writes on a new draft, reads it back and audits the change", async () => {
    const { cookie } = await signInSuperAdmin()
    const { planId } = await seedPlan()

    const saved = await put<PlanMarketingDto>(
      `/platform-plan-marketing/${planId}`,
      {
        tagline: { en: "Built for warehouses", ar: "للمستودعات" },
        badge: { en: "New" },
        isHighlighted: false,
        ctaLabel: { en: "Choose" },
        ctaTarget: "https://avuny.example/pricing",
        bullets: ["module.inventory", "feature.batches"],
      },
      cookie
    )
    expect(saved.status, JSON.stringify(saved.body)).toBe(200)
    expect(saved.body.data!.version).toBe(2)
    expect(saved.body.data!.marketing.bullets).toEqual([
      "module.inventory",
      "feature.batches",
    ])

    const reread = await get<PlanMarketingDto>(
      `/platform-plan-marketing/${planId}`,
      cookie
    )
    expect(reread.body.data!.planVersionId).toBe(saved.body.data!.planVersionId)
    expect(reread.body.data!.marketing.tagline).toEqual({
      en: "Built for warehouses",
      ar: "للمستودعات",
    })

    const audits = await db
      .select()
      .from(platformAuditEvents)
      .where(
        and(
          eq(
            platformAuditEvents.action,
            PLATFORM_AUDIT_ACTIONS.PLAN_MARKETING_UPDATED
          ),
          eq(platformAuditEvents.resourceId, planId)
        )
      )
    expect(audits.length).toBe(1)
  })

  it("opens a draft on the published marketing, so publishing keeps the copy", async () => {
    const { cookie } = await signInSuperAdmin()
    const { planId, publishedId } = await seedPlan()
    await db.insert(planMarketing).values({
      planVersionId: publishedId,
      tagline: { en: "Published copy" },
      bullets: ["module.sales"],
    })

    await db.transaction(async (tx) => {
      await createDraft(tx, planId)
    })

    const res = await get<PlanMarketingDto>(
      `/platform-plan-marketing/${planId}`,
      cookie
    )
    expect(res.status).toBe(200)
    expect(res.body.data!.version).toBe(2)
    expect(res.body.data!.marketing.tagline).toEqual({ en: "Published copy" })
    expect(res.body.data!.marketing.bullets).toEqual(["module.sales"])
  })

  it("refuses more bullets than the cap and a target the landing cannot follow", async () => {
    const { cookie } = await signInSuperAdmin()
    const { planId } = await seedPlan()
    const path = `/platform-plan-marketing/${planId}`

    const tooMany = await put(
      path,
      {
        ...PLAN_MARKETING_DEFAULTS,
        bullets: Array.from(
          { length: PLAN_MARKETING_BULLETS_MAX + 1 },
          (_, i) => `module.m${i}`
        ),
      },
      cookie
    )
    expect(tooMany.status).toBe(422)

    const badTarget = await put(
      path,
      {
        ...PLAN_MARKETING_DEFAULTS,
        ctaTarget: "pricing",
      },
      cookie
    )
    expect(badTarget.status).toBe(422)
  })

  it("answers 404 for a plan that does not exist", async () => {
    const { cookie } = await signInSuperAdmin()
    const res = await get(
      "/platform-plan-marketing/00000000-0000-4000-8000-000000000000",
      cookie
    )
    expect(res.status).toBe(404)
    expect(res.body.code).toBe(Code.PLAN_NOT_FOUND)
  })
})
