import { beforeEach, describe, expect, it } from "vitest"
import { eq } from "@avuny/db"
import {
  currencies,
  organizationEntitlements,
  organizationUsers,
  organizations,
  plans,
  subscriptions,
  timezones,
  userIdentifiers,
  users,
} from "@avuny/db"
import {
  PLATFORM_AUTH_COOKIE_NAME,
  type PlatformAdminDto,
  type PlatformAuthSuccess,
  type PlatformAcceptInviteResponse,
  type PlatformSubscription,
  type PlatformSubscriptionExport,
  type PlatformSubscriptionList,
} from "@avuny/contracts/platform-admin"
import { app } from "../../routes.js"
import { db } from "../../db.js"
import { resetPlatformTables } from "../../test-support/database.js"
import { syncPlatformRoles } from "../platform-role/platform-role.seed.js"
import { bootstrapPlatformAdmin } from "../platform-admin/platform-admin.bootstrap.js"
import { withFreshTotp } from "../../test-support/totp.js"
import { entitlementOnlyRowsQuery } from "./platform-subscription.service.js"

/** A4-04 subscriptions list, cancel, resume and change over HTTP. */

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
    planName: `Plan ${tag}`,
    email: `owner${tag}@orgtest.example`,
    cleanup,
  }
}

const NIL = "00000000-0000-4000-8000-000000000000"

describe("subscription screens (A4-04)", () => {
  it("lists, cancels at period end, resumes, then cancels now", async () => {
    const { cookie } = await signInSuperAdmin()
    const seeded = await seedOrg()
    try {
      const list = await get<PlatformSubscriptionList>(
        `/platform-subscriptions?q=${seeded.tag}`,
        cookie
      )
      expect(list.status, JSON.stringify(list.body)).toBe(200)
      expect(list.body.data!.items).toHaveLength(1)
      const sub = list.body.data!.items[0]!
      expect(sub.orgId).toBe(seeded.org.id)
      expect(sub.planName).toBe(seeded.planName)
      expect(sub.status).toBe("active")
      const base = `/platform-subscriptions/${sub.id}`

      const noResume = await post(`${base}/resume`, { reason: "oops" }, cookie)
      expect(noResume.status).toBe(409)
      expect(noResume.body.code).toBe("NOTHING_TO_RESUME")

      const canceling = await post<PlatformSubscription>(
        `${base}/cancel`,
        { reason: "customer asked" },
        cookie
      )
      expect(canceling.status, JSON.stringify(canceling.body)).toBe(200)
      expect(canceling.body.data!.status).toBe("canceling")

      const resumed = await post<PlatformSubscription>(
        `${base}/resume`,
        { reason: "customer changed mind" },
        cookie
      )
      expect(resumed.status, JSON.stringify(resumed.body)).toBe(200)
      expect(resumed.body.data!.status).toBe("active")

      const gone = await post<PlatformSubscription>(
        `${base}/cancel`,
        { immediately: true, reason: "chargeback" },
        cookie
      )
      expect(gone.status, JSON.stringify(gone.body)).toBe(200)
      expect(gone.body.data!.status).toBe("canceled")

      const again = await post(`${base}/cancel`, { reason: "twice" }, cookie)
      expect(again.status).toBe(409)
      expect(again.body.code).toBe("SUBSCRIPTION_NOT_LIVE")
    } finally {
      await seeded.cleanup()
    }
  })

  it("answers 404 for unknown subscriptions and plans", async () => {
    const { cookie } = await signInSuperAdmin()
    const seeded = await seedOrg()
    try {
      const missing = await post(
        `/platform-subscriptions/${NIL}/cancel`,
        { reason: "none" },
        cookie
      )
      expect(missing.status).toBe(404)
      expect(missing.body.code).toBe("SUBSCRIPTION_NOT_FOUND")
      const list = await get<PlatformSubscriptionList>(
        `/platform-subscriptions?q=${seeded.tag}`,
        cookie
      )
      const id = list.body.data!.items[0]!.id
      const noPlan = await post(
        `/platform-subscriptions/${id}/change`,
        { planId: NIL, reason: "pilot" },
        cookie
      )
      expect(noPlan.status).toBe(404)
      expect(noPlan.body.code).toBe("PLAN_NOT_FOUND")
    } finally {
      await seeded.cleanup()
    }
  })
})

/**
 * The third state (#1446): an organization whose entitlements exist with no subscription row behind
 * it. Nothing else about it is special - that is the point, it is a normal organization whose
 * creation path never attached a subscription.
 */
const seedEntitlementOnlyOrg = async () => {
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
    value: `ent${tag}@orgtest.example`,
    isPrimary: true,
    verifiedAt: new Date(),
  })
  const [org] = await db
    .insert(organizations)
    .values({
      code: `ent${tag}`,
      name: `Ent Only ${tag}`,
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
  await db.insert(organizationEntitlements).values({
    orgId: org!.id,
    resolved: { modules: {}, features: {}, limits: {}, accessState: "full" },
  })
  const cleanup = async () => {
    await db
      .delete(organizationEntitlements)
      .where(eq(organizationEntitlements.orgId, org!.id))
    await db
      .delete(organizationUsers)
      .where(eq(organizationUsers.orgId, org!.id))
    await db.delete(organizations).where(eq(organizations.id, org!.id))
    await db.delete(users).where(eq(users.id, user!.id))
  }
  return { org: org!, tag, cleanup }
}

describe("the third state: entitlements with no subscription (#1446)", () => {
  it("finds it by the absence of a subscription row, not by inventing one", () => {
    // toSQL() renders without executing, so this pins the shape of the query itself: the outer join
    // that survives a missing subscription, and the null test that keeps only the missing ones.
    const sql = entitlementOnlyRowsQuery(db).toSQL().sql.toLowerCase()
    expect(sql).toContain('left join "subscriptions"')
    expect(sql).toContain("is null")
    expect(sql).not.toContain('inner join "subscriptions"')
  })

  it("lists the organization once, as an entitlement row, and the export carries the same marker", async () => {
    const { cookie } = await signInSuperAdmin()
    const seeded = await seedEntitlementOnlyOrg()
    try {
      const list = await get<PlatformSubscriptionList>(
        `/platform-subscriptions?q=${seeded.tag}`,
        cookie
      )
      expect(list.status, JSON.stringify(list.body)).toBe(200)
      const items = list.body.data!.items
      expect(items).toHaveLength(1)
      const row = items[0]!
      expect(row.orgId).toBe(seeded.org.id)
      expect(row.source).toBe("entitlement")
      // No plan and no status, because the snapshot stores neither.
      expect(row.planName).toBeNull()
      expect(row.status).toBeNull()

      const exported = await get<PlatformSubscriptionExport>(
        `/platform-subscriptions-export?q=${seeded.tag}`,
        cookie
      )
      expect(exported.status, JSON.stringify(exported.body)).toBe(200)
      expect(exported.body.data!.rowCount).toBe(1)
      const csv = exported.body.data!.content
      expect(csv).toContain(seeded.org.code)
      expect(csv).toContain("entitlement")
    } finally {
      await seeded.cleanup()
    }
  })

  it("refuses cancel and change plan on it, because there is no subscription to mutate", async () => {
    const { cookie } = await signInSuperAdmin()
    const seeded = await seedEntitlementOnlyOrg()
    try {
      const list = await get<PlatformSubscriptionList>(
        `/platform-subscriptions?q=${seeded.tag}`,
        cookie
      )
      const id = list.body.data!.items[0]!.id

      const cancel = await post(
        `/platform-subscriptions/${id}/cancel`,
        { reason: "no subscription behind it" },
        cookie
      )
      expect(cancel.status).toBe(404)
      expect(cancel.body.code).toBe("SUBSCRIPTION_NOT_FOUND")

      const change = await post(
        `/platform-subscriptions/${id}/change`,
        { planId: NIL, reason: "pilot" },
        cookie
      )
      expect(change.status).toBe(404)
      expect(change.body.code).toBe("SUBSCRIPTION_NOT_FOUND")
    } finally {
      await seeded.cleanup()
    }
  })
})
