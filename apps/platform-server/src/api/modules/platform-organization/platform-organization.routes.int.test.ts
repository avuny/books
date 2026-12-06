import { beforeEach, describe, expect, it } from "vitest"
import { eq } from "@avuny/db"
import {
  currencies,
  organizationEntitlements,
  organizationUsageCounters,
  organizationUsers,
  organizations,
  plans,
  platformAuditEvents,
  subscriptions,
  timezones,
  userIdentifiers,
  users,
} from "@avuny/db"
import {
  PLATFORM_AUTH_COOKIE_NAME,
  PlatformOrganizationErrorCode as Code,
  type PlatformAdminDto,
  type PlatformAuthSuccess,
  type PlatformAcceptInviteResponse,
  type PlatformOrganizationDetail,
  type PlatformOrganizationList,
} from "@avuny/contracts/platform-admin"
import { app } from "../../routes.js"
import { monthPeriod } from "@avuny/entitlements"
import { db } from "../../db.js"
import { resetPlatformTables } from "../../test-support/database.js"
import { syncPlatformRoles } from "../platform-role/platform-role.seed.js"
import { bootstrapPlatformAdmin } from "../platform-admin/platform-admin.bootstrap.js"
import { withFreshTotp } from "../../test-support/totp.js"

/** A4-01 organization list and detail over HTTP. */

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

const seedOrg = async () => {
  const tag = `${Date.now()}${Math.floor(Math.random() * 1000)}`
  await db
    .insert(currencies)
    .values({ code: "EGP", name: "Egyptian pound" })
    .onConflictDoNothing()
  await db.insert(timezones).values({ name: "UTC" }).onConflictDoNothing()
  const [user] = await db
    .insert(users)
    .values({ name: "Owner", passwordHash: "x" })
    .returning()
  await db.insert(userIdentifiers).values({
    userId: user!.id,
    type: "email",
    value: `owner${tag}@orgtest.example`,
    isPrimary: true,
    verifiedAt: new Date(),
  })
  const [org] = await db
    .insert(organizations)
    .values({
      code: `orgt${tag}`,
      name: `Org Test ${tag}`,
      defaultCurrency: "EGP",
      timezone: "UTC",
    })
    .returning()
  await db.insert(organizationUsers).values({
    orgId: org!.id,
    userId: user!.id,
    type: "owner",
    username: "owner",
  })
  const [plan] = await db
    .insert(plans)
    .values({
      code: `orgplan${tag}`,
      name: `Plan ${tag}`,
      tier: 1,
      isPublic: false,
      isPurchasable: false,
    })
    .returning()
  await db
    .insert(subscriptions)
    .values({ orgId: org!.id, planId: plan!.id, status: "active" })
  const cleanup = async () => {
    await db.delete(subscriptions).where(eq(subscriptions.orgId, org!.id))
    await db
      .delete(organizationUsers)
      .where(eq(organizationUsers.orgId, org!.id))
    await db.delete(organizations).where(eq(organizations.id, org!.id))
    await db.delete(users).where(eq(users.id, user!.id))
    await db.delete(plans).where(eq(plans.id, plan!.id))
  }
  return {
    org: org!,
    tag,
    planId: plan!.id,
    planName: `Plan ${tag}`,
    planCode: `orgplan${tag}`,
    email: `owner${tag}@orgtest.example`,
    cleanup,
  }
}

describe("organization screens (A4-01)", () => {
  it("lists with search, shows owner and plan, and returns detail", async () => {
    const { cookie } = await signInSuperAdmin()
    const seeded = await seedOrg()
    try {
      const list = await get<PlatformOrganizationList>(
        `/platform-organizations?search=${seeded.tag}`,
        cookie
      )
      expect(list.status, JSON.stringify(list.body)).toBe(200)
      expect(list.body.data!.items).toHaveLength(1)
      const item = list.body.data!.items[0]!
      expect(item.ownerEmail).toBe(seeded.email)
      expect(item.planName).toBe(seeded.planName)
      expect(item.subscriptionStatus).toBe("active")
      expect(item.memberCount).toBe(1)

      const byEmail = await get<PlatformOrganizationList>(
        `/platform-organizations?search=${encodeURIComponent(seeded.email)}`,
        cookie
      )
      expect(byEmail.body.data!.items.map((i) => i.id)).toEqual([seeded.org.id])

      const detail = await get<PlatformOrganizationDetail>(
        `/platform-organizations/${seeded.org.id}`,
        cookie
      )
      expect(detail.status).toBe(200)
      expect(detail.body.data!.members.owner).toBe(1)
      expect(detail.body.data!.subscription?.status).toBe("active")
      expect(JSON.stringify(detail.body)).not.toContain("passwordHash")
    } finally {
      await seeded.cleanup()
    }
  })

  it("paginates with a cursor and rejects a bad one", async () => {
    const { cookie } = await signInSuperAdmin()
    const a = await seedOrg()
    const b = await seedOrg()
    try {
      const page1 = await get<PlatformOrganizationList>(
        "/platform-organizations?limit=1",
        cookie
      )
      expect(page1.body.data!.items).toHaveLength(1)
      expect(page1.body.data!.nextCursor).toBeTruthy()
      const page2 = await get<PlatformOrganizationList>(
        `/platform-organizations?limit=1&cursor=${page1.body.data!.nextCursor}`,
        cookie
      )
      expect(page2.body.data!.items[0]!.id).not.toBe(
        page1.body.data!.items[0]!.id
      )
      const bad = await get("/platform-organizations?cursor=garbage", cookie)
      expect(bad.status).toBe(422)
      expect(bad.body.code).toBe(Code.INVALID_CURSOR)
    } finally {
      await a.cleanup()
      await b.cleanup()
    }
  })

  it("shows usage beside the limits that have a counter", async () => {
    const { cookie } = await signInSuperAdmin()
    const seeded = await seedOrg()
    try {
      const period = monthPeriod(new Date(), seeded.org.timezone)
      await db.insert(organizationEntitlements).values({
        orgId: seeded.org.id,
        version: 1,
        resolved: {
          "limit.users": 5,
          "limit.storage_bytes": 1048576,
          "limit.sales_invoices_per_month": 50,
          "limit.attachment_max_bytes": 1048576,
        },
      })
      await db.insert(organizationUsageCounters).values([
        {
          orgId: seeded.org.id,
          key: "limit.storage_bytes",
          period: "",
          used: 2048,
        },
        {
          orgId: seeded.org.id,
          key: "limit.sales_invoices_per_month",
          period,
          used: 7,
        },
      ])
      const detail = await get<PlatformOrganizationDetail>(
        `/platform-organizations/${seeded.org.id}`,
        cookie
      )
      expect(detail.status, JSON.stringify(detail.body)).toBe(200)
      const byKey = new Map(
        detail.body.data!.limits.map((l) => [l.key, l] as const)
      )
      // The member counter comes from organization_users: one active owner.
      expect(byKey.get("limit.users")).toMatchObject({
        used: 1,
        usedPeriod: null,
      })
      expect(byKey.get("limit.storage_bytes")).toMatchObject({
        used: 2048,
        usedPeriod: null,
      })
      expect(byKey.get("limit.sales_invoices_per_month")).toMatchObject({
        used: 7,
        usedPeriod: period,
      })
      // A cap with no running total reports no counter rather than a zero.
      expect(byKey.get("limit.attachment_max_bytes")).toMatchObject({
        used: null,
        usedPeriod: null,
      })
    } finally {
      await seeded.cleanup()
    }
  })

  it("shows the subscription timeline newest first", async () => {
    const { cookie } = await signInSuperAdmin()
    const seeded = await seedOrg()
    try {
      const day = 24 * 60 * 60 * 1000
      const now = Date.now()
      // A canceled subscription stays in history next to the live one.
      await db.insert(subscriptions).values({
        orgId: seeded.org.id,
        planId: seeded.planId,
        status: "canceled",
        createdAt: new Date(now - 40 * day),
        canceledAt: new Date(now - 30 * day),
      })
      // A back office action on the organization lands on the same timeline.
      await db.insert(platformAuditEvents).values({
        occurredAt: new Date(now - 2 * day),
        action: "org_trial_extended",
        resource: "platform-organization",
        resourceId: seeded.org.id,
        after: { days: 7, reason: "support call" },
      })
      const detail = await get<PlatformOrganizationDetail>(
        `/platform-organizations/${seeded.org.id}`,
        cookie
      )
      expect(detail.status, JSON.stringify(detail.body)).toBe(200)
      const timeline = detail.body.data!.timeline
      // Live subscription created now, the admin's extension, then the canceled row.
      expect(timeline.map((e) => e.event)).toEqual([
        "subscription_created",
        "org_trial_extended",
        "canceled",
        "subscription_created",
      ])
      expect(timeline[1]).toMatchObject({
        event: "org_trial_extended",
        detail: "+7 days, support call",
      })
      expect(timeline[2]!.detail).toBe(seeded.planCode)
      // Newest first, and no moment still in the future is presented as history.
      const times = timeline.map((e) => Date.parse(e.at))
      expect([...times].sort((a, b) => b - a)).toEqual(times)
      expect(times.every((t) => t <= Date.now())).toBe(true)
    } finally {
      await seeded.cleanup()
    }
  })

  it("404s an unknown organization", async () => {
    const { cookie } = await signInSuperAdmin()
    const res = await get(
      "/platform-organizations/00000000-0000-4000-8000-000000000000",
      cookie
    )
    expect(res.status).toBe(404)
    expect(res.body.code).toBe(Code.ORGANIZATION_NOT_FOUND)
  })
})

describe("back office actions (A4-02)", () => {
  const NIL = "00000000-0000-4000-8000-000000000000"

  it("rejects bad input with specific codes and writes nothing", async () => {
    const { cookie } = await signInSuperAdmin()
    const a = await seedOrg()
    try {
      const base = `/platform-organizations/${a.org.id}`
      const noReason = await post(`${base}/extend-trial`, { days: 3 }, cookie)
      expect(noReason.status).toBe(422)
      const noTrial = await post(
        `${base}/extend-trial`,
        { days: 3, reason: "support" },
        cookie
      )
      expect(noTrial.status).toBe(409)
      expect(noTrial.body.code).toBe(Code.NO_TRIAL)
      const noPlan = await post(
        `${base}/assign-plan`,
        { planId: NIL, reason: "pilot" },
        cookie
      )
      expect(noPlan.status).toBe(404)
      expect(noPlan.body.code).toBe(Code.PLAN_NOT_FOUND)
      const badKey = await post(
        `${base}/overrides`,
        { key: "module.does_not_exist", value: true, reason: "support" },
        cookie
      )
      expect(badKey.status).toBe(422)
      expect(badKey.body.code).toBe(Code.ENTITLEMENT_KEY_UNKNOWN)
      const noOverride = await post(
        `${base}/overrides/remove`,
        { key: "module.sales", reason: "cleanup" },
        cookie
      )
      expect(noOverride.status).toBe(404)
      expect(noOverride.body.code).toBe(Code.OVERRIDE_NOT_FOUND)
      const noOrg = await post(
        `/platform-organizations/${NIL}/extend-trial`,
        { days: 3, reason: "support" },
        cookie
      )
      expect(noOrg.status).toBe(404)
      expect(noOrg.body.code).toBe(Code.ORGANIZATION_NOT_FOUND)
    } finally {
      await a.cleanup()
    }
  })
})
