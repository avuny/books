import { beforeEach, describe, expect, it } from "vitest"
import { and, eq } from "@avuny/db"
import {
  platformAdmins,
  platformAuditEvents,
  siteContentVersions,
} from "@avuny/db"
import {
  PLATFORM_AUDIT_ACTIONS,
  PLATFORM_AUTH_COOKIE_NAME,
  SiteErrorCode as Code,
  type PlatformAcceptInviteResponse,
  type PlatformAuthSuccess,
  type SiteBlockDto,
  type SitePageSummary,
  type SitePublishCheck,
  type SitePublishResult,
  type SiteVersionSummary,
} from "@avuny/contracts/platform-admin"
import { app } from "../../routes.js"
import { db } from "../../db.js"
import { resetPlatformTables } from "../../test-support/database.js"
import { syncPlatformRoles } from "../platform-role/platform-role.seed.js"
import { bootstrapPlatformAdmin } from "../platform-admin/platform-admin.bootstrap.js"
import { withFreshTotp } from "../../test-support/totp.js"
import { recomputePublishedSite } from "./platform-site.publish.js"

/**
 * A8-03 step 2: publishing the draft as an immutable snapshot, rolling back to an earlier one, and
 * the version list. The rules themselves are unit tested in the contracts package; here the subject
 * is what the routes write: which row is live, what the hash covers, and what the audit says.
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
const patch = <T>(path: string, json: unknown, cookie?: string) =>
  request<T>("PATCH", path, json, cookie)

const sessionCookieFrom = (setCookie: string | null): string => {
  expect(setCookie).toBeTruthy()
  const pair = setCookie!.split(";")[0]!
  expect(pair.startsWith(`${PLATFORM_AUTH_COOKIE_NAME}=`)).toBe(true)
  return pair
}

const PASSWORD = "correct horse battery staple"

const signInSuperAdmin = async (): Promise<string> => {
  await syncPlatformRoles(db)
  const boot = await bootstrapPlatformAdmin(db, {
    email: "owner@avuny.dev",
    webAppUrl: "https://admin.example.com",
  })
  expect(boot.created).toBe(true)
  const accept = await post<PlatformAcceptInviteResponse>(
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
      post<PlatformAuthSuccess>("/platform-auth/invites/enroll-totp", {
        enrollmentTicket,
        code,
      }),
    totpSecret
  )
  expect(enroll.status, JSON.stringify(enroll.body)).toBe(200)
  return sessionCookieFrom(enroll.setCookie)
}

const auditRows = (action: string, resourceId: string) =>
  db
    .select()
    .from(platformAuditEvents)
    .where(
      and(
        eq(platformAuditEvents.action, action),
        eq(platformAuditEvents.resourceId, resourceId)
      )
    )

/** The bootstrap super admin, for the recompute trigger's required publisher. */
const adminId = async (): Promise<string> => {
  const [row] = await db.select({ id: platformAdmins.id }).from(platformAdmins)
  expect(row, "a platform admin exists after sign-in").toBeTruthy()
  return row!.id
}

const liveVersions = () =>
  db
    .select()
    .from(siteContentVersions)
    .where(eq(siteContentVersions.status, "published"))

/** A page that passes every landing rule: slugs in both locales and one filled hero block. */
const seedPublishableSite = async (cookie: string): Promise<string> => {
  const page = await post<SitePageSummary>(
    "/platform-site/pages",
    { key: "home", slug: { en: "/", ar: "/ar" } },
    cookie
  )
  expect(page.status, JSON.stringify(page.body)).toBe(201)
  const hero = await post<SiteBlockDto>(
    `/platform-site/pages/${page.body.data!.id}/blocks`,
    {
      type: "hero",
      data: {
        headline: { en: "Stock that agrees with the ledger", ar: "مخزون يطابق الدفاتر" },
        subheadline: { en: "Warehouse to accounting", ar: "من المخزن إلى المحاسبة" },
        primaryCta: null,
        secondaryCta: null,
        mediaId: null,
        badges: [],
      },
    },
    cookie
  )
  expect(hero.status, JSON.stringify(hero.body)).toBe(201)
  return page.body.data!.id
}

beforeEach(async () => {
  await resetPlatformTables(db)
})

describe("publishing the landing site (A8-03)", () => {
  it("refuses a draft that breaks a rule, lists every issue and writes no version", async () => {
    const cookie = await signInSuperAdmin()
    // No Arabic slug: LR1 has something to refuse.
    const page = await post<SitePageSummary>(
      "/platform-site/pages",
      { key: "home", slug: { en: "/" } },
      cookie
    )
    expect(page.status).toBe(201)

    const refused = await post<SitePublishResult>(
      "/platform-site/publish",
      { reason: "first publish" },
      cookie
    )
    expect(refused.status).toBe(422)
    expect(refused.body.code).toBe(Code.PUBLISH_VALIDATION_FAILED)
    expect(await liveVersions()).toHaveLength(0)

    // The pre-flight answers with the issues themselves, so the editor can fix them in one pass.
    const check = await post<SitePublishCheck>(
      "/platform-site/publish/check",
      {},
      cookie
    )
    expect(check.status, JSON.stringify(check.body)).toBe(200)
    expect(check.body.data!.issues).toContainEqual(
      expect.objectContaining({ rule: "LR1", path: "pages.home.slug.ar" })
    )
  })

  it("answers the pre-flight with the page count and the hash a publish would write", async () => {
    const cookie = await signInSuperAdmin()
    await seedPublishableSite(cookie)

    // Nothing is live yet, so the panel has no live hash to compare against; the check still
    // names the hash and the page count this publish would produce (#1028).
    const before = await post<SitePublishCheck>("/platform-site/publish/check", {}, cookie)
    expect(before.status, JSON.stringify(before.body)).toBe(200)
    expect(before.body.data!.issues).toEqual([])
    expect(before.body.data!.pageCount).toBe(1)
    expect(before.body.data!.contentHash).toHaveLength(64)
    // Nothing is live yet, and the answer says so rather than leaving the panel to infer it.
    expect(before.body.data!.liveContentHash).toBeNull()

    const published = await post<SitePublishResult>("/platform-site/publish", {}, cookie)
    expect(published.status, JSON.stringify(published.body)).toBe(200)
    // The hash the operator was shown is the hash that went live, not a different one.
    expect(published.body.data!.contentHash).toBe(before.body.data!.contentHash)
    const [row] = await liveVersions()
    expect(row!.contentHash).toBe(before.body.data!.contentHash)

    // And a check of the now-live draft answers the same hash again, which is what tells the
    // panel a publish would change nothing.
    const after = await post<SitePublishCheck>("/platform-site/publish/check", {}, cookie)
    expect(after.body.data!.contentHash).toBe(before.body.data!.contentHash)
    expect(after.body.data!.pageCount).toBe(1)
    // And once it is live, the check answers the live hash, which is what the confirmation shows
    // moving to the new one.
    expect(after.body.data!.liveContentHash).toBe(before.body.data!.contentHash)
  })

  it("publishes an immutable snapshot, and republishing identical content is a no-op", async () => {
    const cookie = await signInSuperAdmin()
    await seedPublishableSite(cookie)

    const first = await post<SitePublishResult>(
      "/platform-site/publish",
      { reason: "launch" },
      cookie
    )
    expect(first.status, JSON.stringify(first.body)).toBe(200)
    expect(first.body.data!.changed).toBe(true)
    expect(first.body.data!.contentHash).toHaveLength(64)

    const [row] = await liveVersions()
    expect(row!.contentHash).toBe(first.body.data!.contentHash)
    expect(row!.publishedBy).toBeTruthy()
    expect(row!.reason).toBe("launch")
    expect(Object.keys(row!.snapshot)).toContain("pages")

    const audit = await auditRows(
      PLATFORM_AUDIT_ACTIONS.SITE_PUBLISHED,
      first.body.data!.versionId
    )
    expect(audit).toHaveLength(1)
    expect(audit[0]!.after).toMatchObject({
      contentHash: first.body.data!.contentHash,
      reason: "launch",
    })

    // Same content, no reason given: nothing is written and the live row is untouched.
    const noop = await post<SitePublishResult>(
      "/platform-site/publish",
      {},
      cookie
    )
    expect(noop.status, JSON.stringify(noop.body)).toBe(200)
    expect(noop.body.data!.changed).toBe(false)
    expect(noop.body.data!.versionId).toBe(first.body.data!.versionId)
    expect(await liveVersions()).toHaveLength(1)

    // Same content with a reason is recorded, because the reason is history worth keeping.
    const reReason = await post<SitePublishResult>(
      "/platform-site/publish",
      { reason: "re-published after review" },
      cookie
    )
    expect(reReason.status, JSON.stringify(reReason.body)).toBe(200)
    expect(reReason.body.data!.changed).toBe(false)
    expect(reReason.body.data!.contentHash).toBe(first.body.data!.contentHash)
    expect(await liveVersions()).toHaveLength(1)

    const versions = await get<SiteVersionSummary[]>(
      "/platform-site/versions",
      cookie
    )
    expect(versions.status, JSON.stringify(versions.body)).toBe(200)
    expect(versions.body.data!.map((v) => v.id)).toEqual([
      reReason.body.data!.versionId,
      first.body.data!.versionId,
    ])
    expect(versions.body.data![0]!.status).toBe("published")
    expect(versions.body.data![1]!.status).toBe("archived")
  })

  it("rolls back by publishing an earlier snapshot as a new version", async () => {
    const cookie = await signInSuperAdmin()
    const pageId = await seedPublishableSite(cookie)

    const first = await post<SitePublishResult>(
      "/platform-site/publish",
      { reason: "launch" },
      cookie
    )
    expect(first.status, JSON.stringify(first.body)).toBe(200)

    const edited = await patch(
      `/platform-site/pages/${pageId}`,
      { slug: { en: "/", ar: "/ar-home" } },
      cookie
    )
    expect(edited.status, JSON.stringify(edited.body)).toBe(200)

    const second = await post<SitePublishResult>(
      "/platform-site/publish",
      { reason: "arabic slug" },
      cookie
    )
    expect(second.status, JSON.stringify(second.body)).toBe(200)
    expect(second.body.data!.contentHash).not.toBe(first.body.data!.contentHash)

    const rolled = await post<SitePublishResult>(
      "/platform-site/rollback",
      { versionId: first.body.data!.versionId, reason: "slug was wrong" },
      cookie
    )
    expect(rolled.status, JSON.stringify(rolled.body)).toBe(200)
    expect(rolled.body.data!.changed).toBe(true)
    expect(rolled.body.data!.contentHash).toBe(first.body.data!.contentHash)

    const live = await liveVersions()
    expect(live).toHaveLength(1)
    expect(live[0]!.id).toBe(rolled.body.data!.versionId)
    expect(live[0]!.reason).toContain("rollback of")
    expect(live[0]!.reason).toContain("slug was wrong")

    const audit = await auditRows(
      PLATFORM_AUDIT_ACTIONS.SITE_ROLLED_BACK,
      rolled.body.data!.versionId
    )
    expect(audit).toHaveLength(1)
    expect(audit[0]!.after).toMatchObject({
      contentHash: first.body.data!.contentHash,
      restoredFrom: first.body.data!.versionId,
      reason: "slug was wrong",
    })
    expect(audit[0]!.before).toMatchObject({
      contentHash: second.body.data!.contentHash,
    })
  })

  it("recomputes the published snapshot when data outside the site changes (LR7)", async () => {
    const cookie = await signInSuperAdmin()
    const pageId = await seedPublishableSite(cookie)

    const first = await post<SitePublishResult>(
      "/platform-site/publish",
      { reason: "launch" },
      cookie
    )
    expect(first.status, JSON.stringify(first.body)).toBe(200)

    // Nothing changed, so the recompute is free and writes no version.
    const unchanged = await recomputePublishedSite(db, {
      adminId: await adminId(),
      reason: "plan pro published",
    })
    expect(unchanged.success).toBe(true)
    expect(unchanged.success ? unchanged.data : null).toEqual({
      changed: false,
      contentHash: first.body.data!.contentHash,
    })
    expect(await liveVersions()).toHaveLength(1)

    // Now the content the snapshot resolves has moved on.
    const edited = await patch(
      `/platform-site/pages/${pageId}`,
      { slug: { en: "/", ar: "/ar-home" } },
      cookie
    )
    expect(edited.status, JSON.stringify(edited.body)).toBe(200)

    const recomputed = await recomputePublishedSite(db, {
      adminId: await adminId(),
      reason: "plan pro published",
    })
    expect(recomputed.success).toBe(true)
    if (!recomputed.success) return
    expect(recomputed.data!.changed).toBe(true)

    const [live] = await liveVersions()
    expect(live!.contentHash).toBe(recomputed.data!.contentHash)
    expect(live!.reason).toBe("plan pro published")
    expect(
      await auditRows(PLATFORM_AUDIT_ACTIONS.SITE_REPUBLISHED, live!.id)
    ).toHaveLength(1)
  })

  it("refuses a rollback to a draft or to a version that does not exist", async () => {
    const cookie = await signInSuperAdmin()
    await seedPublishableSite(cookie)

    const [draft] = await db
      .insert(siteContentVersions)
      .values({
        status: "draft",
        snapshot: {},
        contentHash: "a".repeat(64),
      })
      .returning()

    const toDraft = await post<SitePublishResult>(
      "/platform-site/rollback",
      { versionId: draft!.id, reason: "testing" },
      cookie
    )
    expect(toDraft.status).toBe(409)
    expect(toDraft.body.code).toBe(Code.VERSION_NOT_ROLLBACKABLE)

    const missing = await post<SitePublishResult>(
      "/platform-site/rollback",
      {
        versionId: "00000000-0000-4000-8000-000000000000",
        reason: "testing",
      },
      cookie
    )
    expect(missing.status).toBe(404)
    expect(missing.body.code).toBe(Code.VERSION_NOT_FOUND)

    // A rollback needs a reason: it puts content in front of the public.
    const noReason = await post(
      "/platform-site/rollback",
      { versionId: draft!.id },
      cookie
    )
    expect(noReason.status).toBe(422)
  })
})
