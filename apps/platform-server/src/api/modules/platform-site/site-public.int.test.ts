import { beforeEach, describe, expect, it } from "vitest"
import {
  PLATFORM_AUTH_COOKIE_NAME,
  SiteErrorCode as Code,
  type PlatformAcceptInviteResponse,
  type PlatformAuthSuccess,
  type SiteBlockDto,
  type SitePageSummary,
  type SitePublicPlans,
  type SitePublicSite,
  type SitePublicVersion,
} from "@avuny/contracts/platform-admin"
import { app } from "../../routes.js"
import { db } from "../../db.js"
import { resetPlatformTables } from "../../test-support/database.js"
import { syncPlatformRoles } from "../platform-role/platform-role.seed.js"
import { bootstrapPlatformAdmin } from "../platform-admin/platform-admin.bootstrap.js"
import { withFreshTotp } from "../../test-support/totp.js"

/**
 * The public landing read API (A8-03 step 3): unauthenticated, published snapshot only, ETag from
 * the content hash and a 304 when the caller already has it.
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
  cookie?: string,
  headers: Record<string, string> = {}
): Promise<{
  status: number
  body: ApiBody<T>
  setCookie: string | null
  etag: string | null
  cacheControl: string | null
}> => {
  const res = await app.request(`/api${path}`, {
    method,
    headers: {
      ...(json !== undefined ? { "content-type": "application/json" } : {}),
      ...(cookie ? { cookie } : {}),
      ...headers,
    },
    body: json === undefined ? undefined : JSON.stringify(json),
  })
  const text = await res.text()
  return {
    status: res.status,
    body: (text ? JSON.parse(text) : { success: false }) as ApiBody<T>,
    setCookie: res.headers.get("set-cookie"),
    etag: res.headers.get("etag"),
    cacheControl: res.headers.get("cache-control"),
  }
}

const get = <T>(path: string, headers: Record<string, string> = {}) =>
  request<T>("GET", path, undefined, undefined, headers)
const post = <T>(path: string, json?: unknown, cookie?: string) =>
  request<T>("POST", path, json, cookie)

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
  const pair = enroll.setCookie!.split(";")[0]!
  expect(pair.startsWith(`${PLATFORM_AUTH_COOKIE_NAME}=`)).toBe(true)
  return pair
}

const seedAndPublish = async (cookie: string): Promise<void> => {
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
        headline: { en: "Stock that agrees", ar: "مخزون متطابق" },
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
  const published = await post("/platform-site/publish", { reason: "launch" }, cookie)
  expect(published.status, JSON.stringify(published.body)).toBe(200)
}

beforeEach(async () => {
  await resetPlatformTables(db)
})

describe("public landing read API (A8-03)", () => {
  it("answers 404 before the site has ever been published", async () => {
    const site = await get<SitePublicSite>("/public/site/en")
    expect(site.status).toBe(404)
    expect(site.body.code).toBe(Code.NOT_PUBLISHED)

    const version = await get<SitePublicVersion>("/public/site/version")
    expect(version.status).toBe(404)
  })

  it("serves the published document per locale without a session, with an ETag", async () => {
    const cookie = await signInSuperAdmin()
    await seedAndPublish(cookie)

    const en = await get<SitePublicSite>("/public/site/en")
    expect(en.status, JSON.stringify(en.body)).toBe(200)
    expect(en.body.data!.locale).toBe("en")
    expect(en.body.data!.pages[0]!.slug).toBe("/")
    expect(en.body.data!.pages[0]!.blocks[0]!.data).toMatchObject({
      headline: "Stock that agrees",
    })
    expect(en.etag).toBe(`"${en.body.data!.contentHash}-en"`)
    expect(en.cacheControl).toContain("max-age=60")

    const ar = await get<SitePublicSite>("/public/site/ar")
    expect(ar.status, JSON.stringify(ar.body)).toBe(200)
    expect(ar.body.data!.pages[0]!.slug).toBe("/ar")
    expect(ar.body.data!.pages[0]!.blocks[0]!.data).toMatchObject({
      headline: "مخزون متطابق",
    })
    expect(ar.etag).not.toBe(en.etag)

    const notModified = await get<SitePublicSite>("/public/site/en", {
      "if-none-match": en.etag!,
    })
    expect(notModified.status).toBe(304)
  })

  it("answers the version and the plans the build asks for", async () => {
    const cookie = await signInSuperAdmin()
    await seedAndPublish(cookie)

    const version = await get<SitePublicVersion>("/public/site/version")
    expect(version.status, JSON.stringify(version.body)).toBe(200)
    expect(version.body.data!.contentHash).toHaveLength(64)
    expect(version.body.data!.snapshotVersion).toBe(1)
    expect(version.etag).toBe(`"${version.body.data!.contentHash}"`)

    const stale = await get<SitePublicVersion>("/public/site/version", {
      "if-none-match": version.etag!,
    })
    expect(stale.status).toBe(304)

    const plans = await get<SitePublicPlans>("/public/plans?locale=ar")
    expect(plans.status, JSON.stringify(plans.body)).toBe(200)
    expect(plans.body.data!.locale).toBe("ar")
    expect(plans.etag).toContain("-plans-ar")
  })

  it("never serves draft content and refuses an unknown locale", async () => {
    const cookie = await signInSuperAdmin()
    await seedAndPublish(cookie)

    // A page created after the publish is draft content: it is not in the public document, because
    // the document is the published snapshot and not the live rows.
    const draft = await post<SitePageSummary>(
      "/platform-site/pages",
      { key: "about", slug: { en: "/about", ar: "/ar/about" } },
      cookie
    )
    expect(draft.status, JSON.stringify(draft.body)).toBe(201)

    const after = await get<SitePublicSite>("/public/site/en")
    expect(after.status, JSON.stringify(after.body)).toBe(200)
    expect(after.body.data!.pages.map((page) => page.key)).toEqual(["home"])

    const badLocale = await get("/public/site/fr")
    expect(badLocale.status).toBe(422)
  })
})
