import { desc, eq } from "@avuny/db"
import { siteMedia, type DB, type PlatformAdmin } from "@avuny/db"
import {
  PLATFORM_AUDIT_ACTIONS,
  SITE_LOCALES,
  SITE_MEDIA_MAX_BYTES,
  SiteErrorCode as Code,
  SiteMediaAltSchema,
  type LocalizedText,
  type SiteMediaDto,
  type SiteMediaMime,
} from "@avuny/contracts/platform-admin"
import { fail, ok, type Result } from "@avuny/utils"
import { writePlatformAudit } from "../platform-auth/platform-auth.audit.js"
import type { RequestContext } from "../platform-auth/platform-auth.service.js"
import { readImageSize, sniffImageMime } from "./site-image-size.js"
import type { SiteMediaStore } from "./site-media.store.js"
import { sanitizeSvg } from "./site-svg-sanitize.js"

/**
 * Landing media service (A8-01b-1). One upload becomes one bucket object and one `site_media` row.
 *
 * Three rules hold here, and each one is the reason a file is refused rather than stored:
 *
 * - The type is decided from the bytes, not from what the upload claimed, and must be one of the
 *   five the table accepts. A file whose header disagrees with its name is not a JPEG.
 * - Width and height are read from the header and stored, because the columns are NOT NULL and the
 *   landing reserves space from them; a file whose size cannot be read is refused.
 * - SVG is sanitized before it is stored, and refused when it cannot be made safe.
 *
 * Alt text is *not* required here: LANDING-SPEC 3.2 requires it in both languages before publish
 * and LR2 enforces that, so the row records which locales are still missing and the library shows
 * it. Nothing in this file can make an image publishable on its own.
 */

type SiteResult<T> = Result<T, Code>

export interface SiteMediaDeps {
  db: DB
  store: SiteMediaStore
}

const EXTENSION: Record<SiteMediaMime, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/svg+xml": "svg",
}

/** The admin-side read route. Public delivery waits on the media hostname (Q17). */
export const siteMediaUrl = (id: string): string => `/platform-site/media/${id}/raw`

const missingAltLocales = (alt: LocalizedText | null): string[] =>
  SITE_LOCALES.filter((locale) => {
    const value = alt?.[locale]
    return typeof value !== "string" || value.trim().length === 0
  })

const toMediaDto = (row: typeof siteMedia.$inferSelect): SiteMediaDto => ({
  id: row.id,
  mime: row.mime,
  width: row.width,
  height: row.height,
  bytes: row.bytes,
  alt: row.alt ?? {},
  url: siteMediaUrl(row.id),
  missingAltLocales: missingAltLocales(row.alt ?? null),
  createdAt: row.createdAt.toISOString(),
})

/**
 * Alt text arrives from a multipart form as a JSON string, and from a test as an object. Both are
 * accepted, both are validated, and a bad value is a 422 rather than a silently empty column.
 */
export const parseSiteMediaAlt = (raw: unknown): SiteResult<LocalizedText> => {
  if (raw === undefined || raw === null || raw === "") return ok({ data: {} })
  let value: unknown = raw
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw)
    } catch {
      return fail({
        error: Code.MEDIA_ALT_INVALID,
        msg: "alt text is not valid JSON",
      })
    }
  }
  const parsed = SiteMediaAltSchema.safeParse(value)
  if (!parsed.success)
    return fail({
      error: Code.MEDIA_ALT_INVALID,
      msg: parsed.error.issues[0]?.message ?? "alt text is invalid",
    })
  return ok({ data: parsed.data })
}

const objectKey = (mime: SiteMediaMime, now: Date): string => {
  const year = now.getUTCFullYear()
  const month = String(now.getUTCMonth() + 1).padStart(2, "0")
  return `site/${year}/${month}/${crypto.randomUUID()}.${EXTENSION[mime]}`
}

export async function createSiteMedia(
  { db, store }: SiteMediaDeps,
  admin: PlatformAdmin,
  input: { bytes: Uint8Array; alt: unknown },
  ctx: RequestContext
): Promise<SiteResult<SiteMediaDto>> {
  const alt = parseSiteMediaAlt(input.alt)
  if (!alt.success) return alt

  if (input.bytes.length === 0)
    return fail({
      error: Code.MEDIA_TYPE_UNSUPPORTED,
      msg: "The file is empty",
    })
  if (input.bytes.length > SITE_MEDIA_MAX_BYTES)
    return fail({
      error: Code.MEDIA_TOO_LARGE,
      msg: `The file is larger than ${Math.round(SITE_MEDIA_MAX_BYTES / (1024 * 1024))} MB`,
    })

  const mime = sniffImageMime(input.bytes)
  if (!mime)
    return fail({
      error: Code.MEDIA_TYPE_UNSUPPORTED,
      msg: "The file is not a png, jpeg, webp, avif or svg image",
    })

  let bytes = input.bytes
  if (mime === "image/svg+xml") {
    const sanitized = sanitizeSvg(new TextDecoder().decode(bytes))
    if (sanitized === null)
      return fail({
        error: Code.MEDIA_TYPE_UNSUPPORTED,
        msg: "The svg carries script or an external reference and could not be made safe",
      })
    bytes = new TextEncoder().encode(sanitized)
  }

  const size = readImageSize(bytes, mime)
  if (!size)
    return fail({
      error: Code.MEDIA_IMAGE_UNREADABLE,
      msg: `The ${mime} header does not carry a readable width and height`,
    })

  const key = objectKey(mime, new Date())
  await store.put(key, bytes, mime)

  try {
    const row = await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(siteMedia)
        .values({
          r2Key: key,
          mime,
          width: size.width,
          height: size.height,
          bytes: bytes.length,
          alt: alt.data,
          createdBy: admin.id,
        })
        .returning()
      await writePlatformAudit(tx, {
        adminId: admin.id,
        action: PLATFORM_AUDIT_ACTIONS.SITE_MEDIA_UPLOADED,
        resource: "platform-site",
        resourceId: inserted!.id,
        before: undefined,
        after: {
          r2Key: key,
          mime,
          width: size.width,
          height: size.height,
          bytes: bytes.length,
          altLocales: Object.keys(alt.data),
        },
        ipAddress: ctx.ipAddress,
      })
      return inserted!
    })
    return ok({ data: toMediaDto(row) })
  } catch (error) {
    // The row is the record; an object without a row is unreachable, so take it back out.
    await store.delete(key).catch(() => undefined)
    throw error
  }
}

export async function listSiteMedia(db: DB): Promise<SiteResult<SiteMediaDto[]>> {
  const rows = await db
    .select()
    .from(siteMedia)
    .orderBy(desc(siteMedia.createdAt))
    .limit(200)
  return ok({ data: rows.map(toMediaDto) })
}

export async function readSiteMedia(
  { db, store }: SiteMediaDeps,
  mediaId: string
): Promise<SiteResult<{ row: typeof siteMedia.$inferSelect; bytes: Uint8Array }>> {
  const [row] = await db.select().from(siteMedia).where(eq(siteMedia.id, mediaId))
  if (!row)
    return fail({ error: Code.MEDIA_NOT_FOUND, msg: "No such image" })
  const object = await store.get(row.r2Key)
  if (!object)
    return fail({
      error: Code.MEDIA_NOT_FOUND,
      msg: "The image row exists but its file is gone from the bucket",
    })
  return ok({ data: { row, bytes: object.bytes } })
}
