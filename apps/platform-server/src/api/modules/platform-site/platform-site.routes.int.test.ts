import { SITE_SETTINGS_DEFAULTS } from "@avuny/contracts/platform-admin"
import { beforeEach, describe, expect, it } from "vitest"
import { and, eq } from "@avuny/db"
import { platformAuditEvents } from "@avuny/db"
import {
  PLATFORM_AUDIT_ACTIONS,
  PLATFORM_AUTH_COOKIE_NAME,
  SiteErrorCode as Code,
  type PlatformAcceptInviteResponse,
  type PlatformAdminDto,
  type PlatformAuthSuccess,
  type SiteBlockDto,
  type SiteMatrixRowDto,
  type SitePageDetail,
  type SitePageSummary,
  type SiteSettingsDto,
} from "@avuny/contracts/platform-admin"
import { app } from "../../routes.js"
import { db } from "../../db.js"
import { resetPlatformTables } from "../../test-support/database.js"
import { syncPlatformRoles } from "../platform-role/platform-role.seed.js"
import { bootstrapPlatformAdmin } from "../platform-admin/platform-admin.bootstrap.js"
import { withFreshTotp } from "../../test-support/totp.js"

/** A8-01c landing content routes over HTTP: pages, blocks, settings, matrix and their audit rows. */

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
const put = <T>(path: string, json: unknown, cookie?: string) =>
  request<T>("PUT", path, json, cookie)
const del = <T>(path: string, cookie?: string) =>
  request<T>("DELETE", path, undefined, cookie)

const sessionCookieFrom = (setCookie: string | null): string => {
  expect(setCookie).toBeTruthy()
  const pair = setCookie!.split(";")[0]!
  expect(pair.startsWith(`${PLATFORM_AUTH_COOKIE_NAME}=`)).toBe(true)
  return pair
}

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
  return {
    cookie: sessionCookieFrom(enroll.setCookie),
    admin: enroll.body.data!.admin,
  }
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

const hero = {
  headline: { en: "Stock that agrees with the ledger" },
  subheadline: { en: "Warehouse to accounting" },
  primaryCta: { label: { en: "Start" }, target: "/signup" },
  secondaryCta: null,
  mediaId: null,
  badges: [],
}

beforeEach(async () => {
  await resetPlatformTables(db)
})

describe("landing content routes (A8-01c)", () => {
  it("creates a page, adds typed blocks, reorders and removes one, auditing each step", async () => {
    const { cookie } = await signInSuperAdmin()

    const created = await post<SitePageSummary>(
      "/platform-site/pages",
      { key: "home", slug: { en: "/", ar: "/ar" } },
      cookie
    )
    expect(created.status, JSON.stringify(created.body)).toBe(201)
    const pageId = created.body.data!.id
    expect(created.body.data).toMatchObject({ key: "home", status: "draft", blockCount: 0 })

    const duplicate = await post(
      "/platform-site/pages",
      { key: "home", slug: { en: "/" } },
      cookie
    )
    expect(duplicate.status).toBe(409)
    expect(duplicate.body.code).toBe(Code.PAGE_KEY_TAKEN)

    const badKey = await post(
      "/platform-site/pages",
      { key: "Home Page", slug: { en: "/home" } },
      cookie
    )
    expect(badKey.status).toBe(422)

    const list = await get<SitePageSummary[]>("/platform-site/pages", cookie)
    expect(list.status).toBe(200)
    expect(list.body.data!.map((p) => p.key)).toEqual(["home"])

    const detail = await get<SitePageDetail>(
      `/platform-site/pages/${pageId}`,
      cookie
    )
    expect(detail.status).toBe(200)
    expect(detail.body.data!.blocks).toEqual([])

    const patchedPage = await patch<SitePageSummary>(
      `/platform-site/pages/${pageId}`,
      {
        seo: {
          title: { en: "Avuny" },
          description: { en: "Warehouse to ledger" },
          ogImageUrl: null,
        },
        status: "draft",
      },
      cookie
    )
    expect(patchedPage.status, JSON.stringify(patchedPage.body)).toBe(200)
    expect(patchedPage.body.data!.seo?.title).toEqual({ en: "Avuny" })

    // A block with no data gets the type's blank document.
    const blankHero = await post<SiteBlockDto>(
      `/platform-site/pages/${pageId}/blocks`,
      { type: "hero" },
      cookie
    )
    expect(blankHero.status, JSON.stringify(blankHero.body)).toBe(201)
    expect(blankHero.body.data).toMatchObject({ type: "hero", position: 0 })
    expect(blankHero.body.data!.data).toMatchObject({ headline: {}, badges: [] })

    const faq = await post<SiteBlockDto>(
      `/platform-site/pages/${pageId}/blocks`,
      { type: "faq", data: { heading: { en: "Questions" }, items: [] } },
      cookie
    )
    expect(faq.status, JSON.stringify(faq.body)).toBe(201)
    expect(faq.body.data!.position).toBe(1)

    const unknownType = await post(
      `/platform-site/pages/${pageId}/blocks`,
      { type: "carousel" },
      cookie
    )
    expect(unknownType.status).toBe(422)
    expect(unknownType.body.code).toBe(Code.BLOCK_TYPE_UNKNOWN)

    const invalidData = await post(
      `/platform-site/pages/${pageId}/blocks`,
      { type: "pricing", data: { heading: {}, price: 499 } },
      cookie
    )
    expect(invalidData.status).toBe(422)
    expect(invalidData.body.code).toBe(Code.BLOCK_DATA_INVALID)

    const edited = await patch<SiteBlockDto>(
      `/platform-site/pages/${pageId}/blocks/${blankHero.body.data!.id}`,
      { data: hero, isVisible: true },
      cookie
    )
    expect(edited.status, JSON.stringify(edited.body)).toBe(200)
    expect(edited.body.data!.data).toMatchObject({
      headline: { en: "Stock that agrees with the ledger" },
    })

    const wrongShape = await patch(
      `/platform-site/pages/${pageId}/blocks/${blankHero.body.data!.id}`,
      { data: { headline: { en: "only a headline" } } },
      cookie
    )
    expect(wrongShape.status).toBe(422)
    expect(wrongShape.body.code).toBe(Code.BLOCK_DATA_INVALID)

    const reordered = await put<SiteBlockDto[]>(
      `/platform-site/pages/${pageId}/blocks/order`,
      { blockIds: [faq.body.data!.id, blankHero.body.data!.id] },
      cookie
    )
    expect(reordered.status, JSON.stringify(reordered.body)).toBe(200)
    expect(reordered.body.data!.map((b) => b.id)).toEqual([
      faq.body.data!.id,
      blankHero.body.data!.id,
    ])
    expect(reordered.body.data!.map((b) => b.position)).toEqual([0, 1])

    const incompleteOrder = await put(
      `/platform-site/pages/${pageId}/blocks/order`,
      { blockIds: [faq.body.data!.id] },
      cookie
    )
    expect(incompleteOrder.status).toBe(404)
    expect(incompleteOrder.body.code).toBe(Code.BLOCK_NOT_FOUND)

    const removed = await del<{ id: string }>(
      `/platform-site/pages/${pageId}/blocks/${faq.body.data!.id}`,
      cookie
    )
    expect(removed.status, JSON.stringify(removed.body)).toBe(200)

    const after = await get<SitePageDetail>(
      `/platform-site/pages/${pageId}`,
      cookie
    )
    expect(after.body.data!.blocks.map((b) => b.id)).toEqual([
      blankHero.body.data!.id,
    ])
    expect(after.body.data!.blockCount).toBe(1)

    // One audit row per mutation, with before/after where something existed before.
    expect(
      await auditRows(PLATFORM_AUDIT_ACTIONS.SITE_PAGE_CREATED, "home")
    ).toHaveLength(1)
    expect(
      await auditRows(PLATFORM_AUDIT_ACTIONS.SITE_PAGE_UPDATED, "home")
    ).toHaveLength(1)
    expect(
      await auditRows(PLATFORM_AUDIT_ACTIONS.SITE_BLOCK_CREATED, "home")
    ).toHaveLength(2)
    expect(
      await auditRows(PLATFORM_AUDIT_ACTIONS.SITE_BLOCK_UPDATED, "home")
    ).toHaveLength(1)
    expect(
      await auditRows(PLATFORM_AUDIT_ACTIONS.SITE_BLOCKS_REORDERED, "home")
    ).toHaveLength(1)
    const deleted = await auditRows(
      PLATFORM_AUDIT_ACTIONS.SITE_BLOCK_DELETED,
      "home"
    )
    expect(deleted).toHaveLength(1)
    expect(deleted[0]!.before).toMatchObject({ type: "faq" })
  })

  it("inserts a block at an index and shifts the rest down", async () => {
    const { cookie } = await signInSuperAdmin()
    const page = await post<SitePageSummary>(
      "/platform-site/pages",
      { key: "pricing", slug: { en: "/pricing" } },
      cookie
    )
    expect(page.status, JSON.stringify(page.body)).toBe(201)
    const pageId = page.body.data!.id
    const first = await post<SiteBlockDto>(
      `/platform-site/pages/${pageId}/blocks`,
      { type: "hero" },
      cookie
    )
    const second = await post<SiteBlockDto>(
      `/platform-site/pages/${pageId}/blocks`,
      { type: "faq" },
      cookie
    )
    expect([first.body.data!.position, second.body.data!.position]).toEqual([0, 1])

    const inserted = await post<SiteBlockDto>(
      `/platform-site/pages/${pageId}/blocks`,
      { type: "stats", position: 0 },
      cookie
    )
    expect(inserted.status, JSON.stringify(inserted.body)).toBe(201)
    expect(inserted.body.data!.position).toBe(0)

    const detail = await get<SitePageDetail>(
      `/platform-site/pages/${pageId}`,
      cookie
    )
    expect(detail.body.data!.blocks.map((b) => [b.type, b.position])).toEqual([
      ["stats", 0],
      ["hero", 1],
      ["faq", 2],
    ])
  })

  it("keeps one settings document per key and audits the replacement", async () => {
    const { cookie } = await signInSuperAdmin()

    const empty = await get<SiteSettingsDto[]>("/platform-site/settings", cookie)
    expect(empty.status).toBe(200)
    expect(empty.body.data).toEqual([])

    const first = await put<SiteSettingsDto>(
      "/platform-site/settings/site",
      {
        data: {
          ...SITE_SETTINGS_DEFAULTS,
          brand: { name: { en: "Avuny", ar: "أفوني" }, tagline: {} },
        },
      },
      cookie
    )
    expect(first.status, JSON.stringify(first.body)).toBe(200)
    expect(first.body.data!.key).toBe("site")
    expect(first.body.data!.data.brand.name.en).toBe("Avuny")

    const changed = {
      ...SITE_SETTINGS_DEFAULTS,
      brand: { name: { en: "Avuny", ar: "أفوني" }, tagline: { en: "Books" } },
    }
    const second = await put<SiteSettingsDto>(
      "/platform-site/settings/site",
      { data: changed },
      cookie
    )
    expect(second.status).toBe(200)
    expect(second.body.data!.data.brand.tagline.en).toBe("Books")

    // The document is typed: a key the schema does not define is refused rather than stored.
    const unknownKey = await put(
      "/platform-site/settings/site",
      { data: { ...SITE_SETTINGS_DEFAULTS, nonsense: true } },
      cookie
    )
    expect(unknownKey.status).toBe(422)

    const list = await get<SiteSettingsDto[]>("/platform-site/settings", cookie)
    expect(list.body.data).toHaveLength(1)

    const badKey = await put("/platform-site/settings/Nav", { data: {} }, cookie)
    expect(badKey.status).toBe(422)

    const rows = await auditRows(
      PLATFORM_AUDIT_ACTIONS.SITE_SETTINGS_UPDATED,
      "settings:site"
    )
    expect(rows).toHaveLength(2)
    const replacement = rows.find((row) => row.before !== null)
    expect(replacement, JSON.stringify(rows)).toBeTruthy()
    expect(replacement!.before).toMatchObject({
      data: { brand: { tagline: {} } },
    })
    expect(replacement!.after).toMatchObject({
      data: { brand: { tagline: { en: "Books" } } },
    })
  })

  it("replaces the matrix in order, drops what is left out and refuses a duplicate key", async () => {
    const { cookie } = await signInSuperAdmin()
    // Audit rows are append-only and the test database is shared, so count the delta this test
    // writes rather than the total: another suite also audits a change to the same resource.
    const matrixAuditBefore = (
      await auditRows(PLATFORM_AUDIT_ACTIONS.SITE_MATRIX_UPDATED, "matrix")
    ).length

    const rows = await put<SiteMatrixRowDto[]>(
      "/platform-site/matrix",
      {
        rows: [
          { catalogKey: "inventory.stock_movements", group: "inventory", isPublic: true },
          { catalogKey: "accounting.journal_entries", group: "accounting", isPublic: true },
        ],
      },
      cookie
    )
    expect(rows.status, JSON.stringify(rows.body)).toBe(200)
    expect(rows.body.data!.map((r) => [r.catalogKey, r.position])).toEqual([
      ["inventory.stock_movements", 0],
      ["accounting.journal_entries", 1],
    ])
    const keptId = rows.body.data![1]!.id

    const reordered = await put<SiteMatrixRowDto[]>(
      "/platform-site/matrix",
      {
        rows: [
          { catalogKey: "accounting.journal_entries", group: "accounting", isPublic: false },
        ],
      },
      cookie
    )
    expect(reordered.status, JSON.stringify(reordered.body)).toBe(200)
    expect(reordered.body.data).toHaveLength(1)
    expect(reordered.body.data![0]).toMatchObject({
      id: keptId,
      position: 0,
      isPublic: false,
    })

    const duplicate = await put(
      "/platform-site/matrix",
      {
        rows: [
          { catalogKey: "inventory.stock_movements", group: "inventory", isPublic: true },
          { catalogKey: "inventory.stock_movements", group: "inventory", isPublic: true },
        ],
      },
      cookie
    )
    expect(duplicate.status).toBe(409)
    expect(duplicate.body.code).toBe(Code.MATRIX_KEY_DUPLICATE)

    const listed = await get<SiteMatrixRowDto[]>("/platform-site/matrix", cookie)
    expect(listed.body.data).toHaveLength(1)

    expect(
      (await auditRows(PLATFORM_AUDIT_ACTIONS.SITE_MATRIX_UPDATED, "matrix")).length
    ).toBe(matrixAuditBefore + 2)
  })

  it("answers 404 for a page that does not exist", async () => {
    const { cookie } = await signInSuperAdmin()
    const missing = await get(
      "/platform-site/pages/00000000-0000-4000-8000-000000000000",
      cookie
    )
    expect(missing.status).toBe(404)
    expect(missing.body.code).toBe(Code.PAGE_NOT_FOUND)

    const block = await post(
      "/platform-site/pages/00000000-0000-4000-8000-000000000000/blocks",
      { type: "hero" },
      cookie
    )
    expect(block.status).toBe(404)
  })
})
