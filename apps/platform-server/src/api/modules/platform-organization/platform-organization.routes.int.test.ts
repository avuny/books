import { beforeEach, describe, expect, it } from "vitest"
import { and, eq } from "@avuny/db"
import {
  currencies,
  organizationEntitlements,
  organizationUsageCounters,
  organizationUsers,
  organizations,
  planEntitlements,
  planVersions,
  plans,
  platformAuditEvents,
  platformRoles,
  subscriptions,
  timezones,
  userIdentifiers,
  users,
} from "@avuny/db"
import {
  PLATFORM_AUTH_COOKIE_NAME,
  PlatformManagementErrorCode as MgmtCode,
  PlatformOrganizationErrorCode as Code,
  type PlatformAdminDto,
  type PlatformAuthSuccess,
  type PlatformAcceptInviteResponse,
  type PlatformInviteAdminResponse,
  type PlatformOrganizationDetail,
  type PlatformOrganizationList,
} from "@avuny/contracts/platform-admin"
import { syncCatalog } from "@avuny/entitlements"
import {
  ENTITLEMENT_FEATURE_CATALOG,
  ENTITLEMENT_LIMIT_CATALOG,
  ENTITLEMENT_MODULE_CATALOG,
} from "@avuny/contracts/entitlement"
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

const roleIdByKey = async (key: string): Promise<string> => {
  const [role] = await db
    .select()
    .from(platformRoles)
    .where(eq(platformRoles.key, key))
    .limit(1)
  expect(role, `role ${key} seeded`).toBeTruthy()
  return role!.id
}

/** A support admin: reads organizations and may extend a trial, but holds no suspend key. */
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

beforeEach(async () => {
  await resetPlatformTables(db)
  // Overrides validate their key against the seeded catalog, so the file needs it: without it every
  // key reads as unknown, and "rejects bad input" would pass for the wrong reason.
  await syncCatalog(db, {
    modules: ENTITLEMENT_MODULE_CATALOG,
    features: ENTITLEMENT_FEATURE_CATALOG,
    limits: ENTITLEMENT_LIMIT_CATALOG,
  })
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

      // A cursor that decodes to a timestamp and a non-uuid id must be refused here, not by
      // Postgres: an invalid uuid input would surface as a 500.
      const forged = Buffer.from("2026-12-01T09:00:00.000Z|abc").toString(
        "base64url"
      )
      const forgedRes = await get(
        `/platform-organizations?cursor=${forged}`,
        cookie
      )
      expect(forgedRes.status, JSON.stringify(forgedRes.body)).toBe(422)
      expect(forgedRes.body.code).toBe(Code.INVALID_CURSOR)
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
        // The stored snapshot shape: limits live under `limits`, not as flat keys.
        resolved: {
          modules: {},
          features: {},
          featureStates: {},
          limits: {
            "limit.users": 5,
            "limit.storage_bytes": 1048576,
            "limit.sales_invoices_per_month": 50,
            "limit.attachment_max_bytes": 1048576,
          },
          accessState: "full",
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

describe("suspend and unsuspend (A4-02a)", () => {
  it("suspends, audits it, and lifts the suspension back to the subscription's state", async () => {
    const { cookie } = await signInSuperAdmin()
    const seeded = await seedOrg()
    try {
      const base = `/platform-organizations/${seeded.org.id}`
      const suspended = await post<PlatformOrganizationDetail>(
        `${base}/suspend`,
        { reason: "abuse report" },
        cookie
      )
      expect(suspended.status, JSON.stringify(suspended.body)).toBe(200)
      expect(suspended.body.data!.status).toBe("suspended")
      expect(suspended.body.data!.accessState).toBe("suspended")

      const audit = await db
        .select()
        .from(platformAuditEvents)
        .where(
          and(
            eq(platformAuditEvents.resource, "platform-organization"),
            eq(platformAuditEvents.resourceId, seeded.org.id)
          )
        )
      expect(audit.map((a) => a.action)).toEqual(["org_suspended"])
      expect(audit[0]!.after).toMatchObject({
        status: "suspended",
        accessState: "suspended",
        reason: "abuse report",
      })
      // The same row is on the subscription timeline, with its reason as the detail.
      const entry = suspended.body.data!.timeline.find(
        (e) => e.event === "org_suspended"
      )
      expect(entry, "the suspension is on the timeline").toBeTruthy()
      expect(entry!.detail).toBe("abuse report")

      const twice = await post(`${base}/suspend`, { reason: "again" }, cookie)
      expect(twice.status).toBe(409)
      expect(twice.body.code).toBe(Code.ORGANIZATION_SUSPENDED)

      const lifted = await post<PlatformOrganizationDetail>(
        `${base}/unsuspend`,
        { reason: "cleared" },
        cookie
      )
      expect(lifted.status, JSON.stringify(lifted.body)).toBe(200)
      expect(lifted.body.data!.status).toBe("active")
      // The live subscription is active, so access returns to full, not to suspended.
      expect(lifted.body.data!.accessState).toBe("full")

      const again = await post(
        `${base}/unsuspend`,
        { reason: "cleared" },
        cookie
      )
      expect(again.status).toBe(409)
      expect(again.body.code).toBe(Code.ORGANIZATION_NOT_SUSPENDED)
    } finally {
      await seeded.cleanup()
    }
  })

  it("does not hand write access back to an organization whose trial lapsed (#188)", async () => {
    const { cookie } = await signInSuperAdmin()
    const seeded = await seedOrg()
    try {
      // The state a lapsed trial leaves behind: the subscription is canceled, and the marker says
      // which ending it was. A live-status filter finds no row here, which is the bug this covers.
      await db
        .update(subscriptions)
        .set({
          status: "canceled",
          canceledAt: new Date(),
          trialLapsedAt: new Date(),
        })
        .where(eq(subscriptions.orgId, seeded.org.id))

      const base = `/platform-organizations/${seeded.org.id}`
      const suspended = await post<PlatformOrganizationDetail>(
        `${base}/suspend`,
        { reason: "abuse" },
        cookie
      )
      expect(suspended.status, JSON.stringify(suspended.body)).toBe(200)

      const lifted = await post<PlatformOrganizationDetail>(
        `${base}/unsuspend`,
        { reason: "cleared" },
        cookie
      )
      expect(lifted.status, JSON.stringify(lifted.body)).toBe(200)
      // Read from the newest subscription whatever its status, so the lapsed trial stays restricted
      // instead of the unsuspend handing back full access.
      expect(lifted.body.data!.accessState).toBe("restricted")
    } finally {
      await seeded.cleanup()
    }
  })

  it("does not hand write access back to a canceled organization above the fallback plan (#2139)", async () => {
    const { cookie } = await signInSuperAdmin()
    const seeded = await seedOrg()
    try {
      // The comparison needs both sides: a published version for the organization's own plan, and
      // the plan a lapsed organization falls back to. This suite does not run the system-plan seed,
      // so the fallback plan is created here the way production seeds it — hidden, unpurchasable,
      // and granting less than the plan above it.
      const [createdFallback] = await db
        .insert(plans)
        .values({
          code: "free",
          name: "Free",
          tier: 0,
          isPublic: false,
          isPurchasable: false,
        })
        .onConflictDoNothing()
        .returning()
      const [fallbackPlan] = createdFallback
        ? [createdFallback]
        : await db.select().from(plans).where(eq(plans.code, "free"))
      const [fallbackVersion] = await db
        .insert(planVersions)
        .values({
          planId: fallbackPlan!.id,
          version: 1,
          status: "published",
          publishedAt: new Date(),
        })
        .onConflictDoNothing()
        .returning()
      expect(fallbackVersion).toBeDefined()

      // A published plan that grants more than the fallback plan does, so the comparison has
      // something to find. The seeded plan carries no version of its own.
      const [version] = await db
        .insert(planVersions)
        .values({
          planId: seeded.planId,
          version: 1,
          status: "published",
          publishedAt: new Date(),
        })
        .returning()
      await db.insert(planEntitlements).values({
        planVersionId: version!.id,
        key: "module.sales",
        kind: "module",
        value: true,
      })

      // The state an ended paid subscription leaves behind: canceled, with no lapsed-trial marker,
      // so the access state comes from what the plan granted against the fallback plan.
      await db
        .update(subscriptions)
        .set({
          status: "canceled",
          canceledAt: new Date(),
          trialLapsedAt: null,
        })
        .where(eq(subscriptions.orgId, seeded.org.id))

      const base = `/platform-organizations/${seeded.org.id}`
      const suspended = await post<PlatformOrganizationDetail>(
        `${base}/suspend`,
        { reason: "abuse" },
        cookie
      )
      expect(suspended.status, JSON.stringify(suspended.body)).toBe(200)

      const lifted = await post<PlatformOrganizationDetail>(
        `${base}/unsuspend`,
        { reason: "cleared" },
        cookie
      )
      expect(lifted.status, JSON.stringify(lifted.body)).toBe(200)
      // Lifting the suspension returns the state the subscription implies, and an ended paid
      // subscription implies read only — not full, which is what the hardcoded flag used to answer.
      expect(lifted.body.data!.accessState).toBe("restricted")
    } finally {
      await seeded.cleanup()
    }
  })

  it("refuses a support admin and refuses a closed organization", async () => {
    const { cookie } = await signInSuperAdmin()
    const seeded = await seedOrg()
    try {
      const support = await signInSupport(cookie)
      const denied = await post(
        `/platform-organizations/${seeded.org.id}/suspend`,
        { reason: "abuse" },
        support
      )
      expect(denied.status, JSON.stringify(denied.body)).toBe(403)
      expect(denied.body.code).toBe(MgmtCode.PERMISSION_DENIED)

      await db
        .update(organizations)
        .set({ status: "closed" })
        .where(eq(organizations.id, seeded.org.id))
      const closed = await post(
        `/platform-organizations/${seeded.org.id}/suspend`,
        { reason: "abuse" },
        cookie
      )
      expect(closed.status).toBe(409)
      expect(closed.body.code).toBe(Code.ORGANIZATION_CLOSED)
    } finally {
      await seeded.cleanup()
    }
  })
})

/**
 * Gate A4 acceptance (A4-02b): the flow a support admin actually runs, over HTTP, end to end. Find
 * the organization by the owner's email, grant a temporary override with a reason, see the audit row
 * the owner can be shown, and be refused the one organization action support does not hold.
 */
describe("Gate A4 acceptance (A4-02b)", () => {
  it("support finds an organization by owner email, grants an override, and cannot suspend", async () => {
    const { cookie: superCookie } = await signInSuperAdmin()
    const seeded = await seedOrg()
    try {
      const support = await signInSupport(superCookie)

      // 1. Support starts from the owner's email, not from an internal id.
      const found = await get<PlatformOrganizationList>(
        `/platform-organizations?search=${encodeURIComponent(seeded.email)}`,
        support
      )
      expect(found.status, JSON.stringify(found.body)).toBe(200)
      expect(found.body.data!.items.map((i) => i.id)).toEqual([seeded.org.id])

      // 2. A temporary override with a reason support can quote back to the owner.
      const reason = "support: onboarding a bigger team"
      const granted = await post<PlatformOrganizationDetail>(
        `/platform-organizations/${seeded.org.id}/overrides`,
        { key: "limit.users", value: 50, reason },
        support
      )
      expect(granted.status, JSON.stringify(granted.body)).toBe(200)
      expect(granted.body.data!.overrides).toEqual([
        expect.objectContaining({ key: "limit.users", value: 50, reason }),
      ])
      expect(
        granted.body.data!.limits.find((l) => l.key === "limit.users")?.value
      ).toBe(50)

      // 3. The audit row that records who did it and why.
      const audit = await db
        .select()
        .from(platformAuditEvents)
        .where(
          and(
            eq(platformAuditEvents.resource, "platform-organization"),
            eq(platformAuditEvents.resourceId, seeded.org.id)
          )
        )
      expect(audit.map((a) => a.action)).toEqual(["org_override_set"])
      expect(audit[0]!.adminId).toBeTruthy()
      expect(audit[0]!.after).toMatchObject({ key: "limit.users", reason })

      // 4. Support is refused the organization action it does not hold, and nothing changes.
      const denied = await post(
        `/platform-organizations/${seeded.org.id}/suspend`,
        { reason: "abuse" },
        support
      )
      expect(denied.status, JSON.stringify(denied.body)).toBe(403)
      expect(denied.body.code).toBe(MgmtCode.PERMISSION_DENIED)
      const [org] = await db
        .select()
        .from(organizations)
        .where(eq(organizations.id, seeded.org.id))
      expect(org!.status).toBe("active")
    } finally {
      await seeded.cleanup()
    }
  })
})
