import { beforeEach, describe, expect, it } from "vitest"
import { and, eq } from "@avuny/db"
import { platformAuditEvents } from "@avuny/db"
import {
  PLATFORM_AUDIT_ACTIONS,
  PLATFORM_AUTH_COOKIE_NAME,
  SITE_MEDIA_MAX_BYTES,
  SiteErrorCode as Code,
  type PlatformAcceptInviteResponse,
  type PlatformAuthSuccess,
  type SiteMediaDto,
} from "@avuny/contracts/platform-admin"
import { app } from "../../routes.js"
import { db } from "../../db.js"
import { resetPlatformTables } from "../../test-support/database.js"
import { syncPlatformRoles } from "../platform-role/platform-role.seed.js"
import { bootstrapPlatformAdmin } from "../platform-admin/platform-admin.bootstrap.js"
import { withFreshTotp } from "../../test-support/totp.js"
import { createMemoryR2Bucket } from "./site-media.store.js"

/**
 * A8-01b-1 media upload over HTTP: an in-memory bucket stands in for the Worker binding, so these
 * cases exercise the real route, the real adapter, the real type sniffing and the real row.
 */

interface ApiBody<T> {
  success: boolean
  data?: T
  code?: string
  message?: string
}

type Env = { SITE_MEDIA?: ReturnType<typeof createMemoryR2Bucket> }

const request = async <T>(
  method: string,
  path: string,
  init: { json?: unknown; form?: FormData; cookie?: string },
  env?: Env
): Promise<{
  status: number
  body: ApiBody<T>
  setCookie: string | null
  bytes: Uint8Array
  headers: Headers
}> => {
  const res = await app.request(
    `/api${path}`,
    {
      method,
      headers: {
        ...(init.json !== undefined ? { "content-type": "application/json" } : {}),
        ...(init.cookie ? { cookie: init.cookie } : {}),
      },
      body:
        init.form !== undefined
          ? init.form
          : init.json === undefined
            ? undefined
            : JSON.stringify(init.json),
    },
    env as never
  )
  // Read once as bytes: a raw image response is not JSON, and reading the body twice would leave
  // the caller with an empty one. Only a JSON answer is parsed, because the raw route replies with
  // the image itself.
  const buffer = await res.arrayBuffer()
  const text = new TextDecoder().decode(buffer)
  const isJson = (res.headers.get("content-type") ?? "").includes("application/json")
  return {
    status: res.status,
    body: (isJson && text ? JSON.parse(text) : { success: res.ok }) as ApiBody<T>,
    setCookie: res.headers.get("set-cookie"),
    bytes: new Uint8Array(buffer),
    headers: res.headers,
  }
}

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
  const accept = await request<PlatformAcceptInviteResponse>(
    "POST",
    "/platform-auth/invites/accept",
    {
      json: {
        token: boot.inviteUrl!.split("token=")[1]!,
        name: "Owner One",
        password: PASSWORD,
      },
    }
  )
  expect(accept.status, JSON.stringify(accept.body)).toBe(200)
  const { enrollmentTicket, totpSecret } = accept.body.data!
  const enroll = await withFreshTotp(
    (code) =>
      request<PlatformAuthSuccess>("POST", "/platform-auth/invites/enroll-totp", {
        json: { enrollmentTicket, code },
      }),
    totpSecret
  )
  expect(enroll.status, JSON.stringify(enroll.body)).toBe(200)
  return sessionCookieFrom(enroll.setCookie)
}

const be32 = (value: number): number[] => [
  (value >>> 24) & 0xff,
  (value >>> 16) & 0xff,
  (value >>> 8) & 0xff,
  value & 0xff,
]

/** A 3x2 png header, which is all the route reads before it stores the file. */
const pngBytes = (width = 3, height = 2): Uint8Array =>
  new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ...be32(13),
    ...new TextEncoder().encode("IHDR"),
    ...be32(width),
    ...be32(height),
    8, 6, 0, 0, 0,
  ])

const uploadForm = (bytes: Uint8Array, name: string, alt?: unknown): FormData => {
  const form = new FormData()
  form.set("file", new File([bytes as BlobPart], name, { type: "application/octet-stream" }))
  if (alt !== undefined) form.set("alt", JSON.stringify(alt))
  return form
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

beforeEach(async () => {
  await resetPlatformTables(db)
})

describe("landing media upload (A8-01b-1)", () => {
  it("stores a png, records its size and alt text, lists it and reads the bytes back", async () => {
    const cookie = await signInSuperAdmin()
    const bucket = createMemoryR2Bucket()
    const bytes = pngBytes(1200, 630)

    const uploaded = await request<SiteMediaDto>(
      "POST",
      "/platform-site/media",
      { form: uploadForm(bytes, "hero.png", { en: "A steel bar on a bench" }), cookie },
      { SITE_MEDIA: bucket }
    )
    expect(uploaded.status, JSON.stringify(uploaded.body)).toBe(200)
    const media = uploaded.body.data!
    expect(media).toMatchObject({
      mime: "image/png",
      width: 1200,
      height: 630,
      bytes: bytes.length,
      alt: { en: "A steel bar on a bench" },
    })
    // The Arabic locale is still empty, and the row says so rather than pretending otherwise.
    expect(media.missingAltLocales).toEqual(["ar"])
    expect(bucket.keys).toHaveLength(1)
    expect(bucket.keys[0]).toMatch(/^site\/\d{4}\/\d{2}\/[0-9a-f-]+\.png$/)

    const audited = await auditRows(PLATFORM_AUDIT_ACTIONS.SITE_MEDIA_UPLOADED, media.id)
    expect(audited).toHaveLength(1)
    expect(audited[0]!.after).toMatchObject({ mime: "image/png", width: 1200, height: 630 })

    const listed = await request<SiteMediaDto[]>("GET", "/platform-site/media", { cookie })
    expect(listed.status).toBe(200)
    expect(listed.body.data!.map((row) => row.id)).toEqual([media.id])

    const raw = await request("GET", `/platform-site/media/${media.id}/raw`, { cookie }, { SITE_MEDIA: bucket })
    expect(raw.status, JSON.stringify(raw.body)).toBe(200)
    expect(raw.headers.get("content-type")).toContain("image/png")
    expect(raw.headers.get("x-content-type-options")).toBe("nosniff")
    expect(Array.from(raw.bytes)).toEqual(Array.from(bytes))
  })

  it("decides the type from the bytes, so a pdf named .png is refused and nothing is stored", async () => {
    const cookie = await signInSuperAdmin()
    const bucket = createMemoryR2Bucket()
    const pdf = new TextEncoder().encode("%PDF-1.7 not an image")

    const refused = await request(
      "POST",
      "/platform-site/media",
      { form: uploadForm(pdf, "hero.png"), cookie },
      { SITE_MEDIA: bucket }
    )
    expect(refused.status).toBe(422)
    expect(refused.body.code).toBe(Code.MEDIA_TYPE_UNSUPPORTED)
    expect(bucket.keys).toHaveLength(0)
  })

  it("refuses a file over the size limit before it reaches the bucket", async () => {
    const cookie = await signInSuperAdmin()
    const bucket = createMemoryR2Bucket()
    const oversized = new Uint8Array(SITE_MEDIA_MAX_BYTES + 1)
    oversized.set(pngBytes())

    const refused = await request(
      "POST",
      "/platform-site/media",
      { form: uploadForm(oversized, "huge.png"), cookie },
      { SITE_MEDIA: bucket }
    )
    expect(refused.status).toBe(422)
    expect(refused.body.code).toBe(Code.MEDIA_TOO_LARGE)
    expect(bucket.keys).toHaveLength(0)
  })

  it("sanitizes an svg on the way in, and refuses one that cannot be made safe", async () => {
    const cookie = await signInSuperAdmin()
    const bucket = createMemoryR2Bucket()
    const dirty = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script><rect width="10" height="10"/></svg>'
    )

    const stored = await request<SiteMediaDto>(
      "POST",
      "/platform-site/media",
      { form: uploadForm(dirty, "icon.svg"), cookie },
      { SITE_MEDIA: bucket }
    )
    expect(stored.status, JSON.stringify(stored.body)).toBe(200)
    const key = bucket.keys[0]!
    const object = await bucket.get(key)
    const storedText = new TextDecoder().decode(new Uint8Array(await object!.arrayBuffer()))
    expect(storedText.toLowerCase()).not.toContain("<script")

    const entity = new TextEncoder().encode(
      '<!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]><svg xmlns="http://www.w3.org/2000/svg" width="10" height="10">&x;</svg>'
    )
    const refused = await request(
      "POST",
      "/platform-site/media",
      { form: uploadForm(entity, "evil.svg"), cookie },
      { SITE_MEDIA: bucket }
    )
    expect(refused.status).toBe(422)
    expect(refused.body.code).toBe(Code.MEDIA_TYPE_UNSUPPORTED)
  })

  it("refuses alt text that is too long, and an upload with no file field", async () => {
    const cookie = await signInSuperAdmin()
    const bucket = createMemoryR2Bucket()

    const longAlt = await request(
      "POST",
      "/platform-site/media",
      { form: uploadForm(pngBytes(), "hero.png", { en: "x".repeat(400) }), cookie },
      { SITE_MEDIA: bucket }
    )
    expect(longAlt.status).toBe(422)
    expect(longAlt.body.code).toBe(Code.MEDIA_ALT_INVALID)

    const empty = new FormData()
    empty.set("alt", JSON.stringify({ en: "no file here" }))
    const noFile = await request(
      "POST",
      "/platform-site/media",
      { form: empty, cookie },
      { SITE_MEDIA: bucket }
    )
    expect(noFile.status).toBe(422)
    expect(noFile.body.code).toBe(Code.MEDIA_TYPE_UNSUPPORTED)
    expect(bucket.keys).toHaveLength(0)
  })

  it("answers 503 rather than a false success when no bucket is bound", async () => {
    const cookie = await signInSuperAdmin()
    const refused = await request(
      "POST",
      "/platform-site/media",
      { form: uploadForm(pngBytes(), "hero.png"), cookie },
      {}
    )
    expect(refused.status).toBe(503)
    expect(refused.body.code).toBe(Code.MEDIA_STORE_UNAVAILABLE)
  })

  it("refuses an unauthenticated upload and a missing image on the raw route", async () => {
    const anonymous = await request(
      "POST",
      "/platform-site/media",
      { form: uploadForm(pngBytes(), "hero.png") },
      { SITE_MEDIA: createMemoryR2Bucket() }
    )
    expect(anonymous.status).toBe(401)

    const cookie = await signInSuperAdmin()
    const missing = await request(
      "GET",
      "/platform-site/media/00000000-0000-4000-8000-000000000000/raw",
      { cookie },
      { SITE_MEDIA: createMemoryR2Bucket() }
    )
    expect(missing.status).toBe(404)
    expect(missing.body.code).toBe(Code.MEDIA_NOT_FOUND)
  })
})
