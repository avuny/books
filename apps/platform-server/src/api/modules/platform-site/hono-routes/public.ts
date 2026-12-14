import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult } from "@avuny/hono"
import { cors } from "hono/cors"
import { globalErrorResponses } from "@avuny/utils"
import { fail, ok } from "@avuny/utils"
import {
  SiteErrorCode as Code,
  SiteLocaleSchema,
  SitePublicPlansSchema,
  SitePublicSiteSchema,
  SitePublicVersionSchema,
} from "@avuny/contracts/platform-admin"
import { platformSiteErrorsHttpMap as errors } from "../../platform-admin/platform-management.errors.js"
import { jsonError, jsonOk } from "../../platform-auth/hono-routes/_shared.js"
import { config } from "../../../index.js"
import { db as defaultDb } from "../../../db.js"
import type { DB } from "@avuny/db"
import {
  loadPublishedSite,
  projectPlans,
  projectSiteSnapshot,
  projectVersion,
} from "../site-public.js"

/**
 * The public landing read API (A8-03 step 3).
 *
 * Three unauthenticated routes: the site document for a locale, the plan cards, and the version the
 * build checks before fetching. They serve only the published snapshot row, carry the content hash
 * as their ETag so a repeat request answers 304, and cache for a minute with revalidation.
 *
 * CORS is applied here rather than globally: the admin allowlist must never admit the landing origin
 * to the admin API, and this is the only place the landing origin is welcome.
 */

const CACHE_CONTROL = "public, max-age=60, must-revalidate"

const errorMap = errors

const etagFor = (contentHash: string, suffix?: string): string =>
  `"${suffix ? `${contentHash}-${suffix}` : contentHash}"`

const isNotModified = (
  ifNoneMatch: string | undefined,
  etag: string
): boolean => {
  if (!ifNoneMatch) return false
  return ifNoneMatch
    .split(",")
    .map((value) => value.trim())
    .some((value) => value === etag || value === "*" || value === `W/${etag}`)
}

export interface PublicSiteRouteDeps {
  db?: DB
  /** Absolute base for media URLs; empty until the public media hostname is decided (Q17). */
  mediaBaseUrl?: string
  /** The landing origin allowed to call these routes from a browser. */
  landingOrigin?: string
}

export const createPublicSiteRoutes = ({
  db = defaultDb,
  mediaBaseUrl,
  landingOrigin,
}: PublicSiteRouteDeps = {}) => {
  const router = createOpenAPIRouter()
  // Read the environment per request rather than at import: the OpenAPI generator imports this
  // module without any secrets set, and config validation must not run there.
  const mediaBase = () => mediaBaseUrl ?? config.SITE_MEDIA_BASE_URL
  const allowedOrigin = () => landingOrigin ?? config.LANDING_ORIGIN
  router.use(
    "/public/*",
    cors({
      origin: (origin) => (origin === allowedOrigin() ? origin : ""),
      allowMethods: ["GET", "OPTIONS"],
    })
  )

  // These responses are cacheable for a minute and the CORS header differs per request origin, so a
  // shared cache has to key on the origin. Without this it can serve one site's response, header
  // included, to another, or hand a headerless response to the landing.
  router.use("/public/*", async (c, next) => {
    await next()
    c.header("Vary", "Origin")
  })

  const opts = {
    successStatus: 200 as const,
    errorMap,
    moduleName: "public-site",
  }
  const base = {
    404: jsonError("Not published", [Code.NOT_PUBLISHED]),
    ...globalErrorResponses,
  }
  const notModified = { description: "Not modified since the given ETag" }
  const localeParams = z.object({ locale: SiteLocaleSchema })
  const plansQuery = z.object({ locale: SiteLocaleSchema.optional() })

  const version = createRoute({
    method: "get",
    path: "/public/site/version",
    operationId: "publicGetSiteVersion",
    tags: ["public-site"],
    summary: "The content hash and publish time of the live site",
    responses: {
      ...base,
      200: jsonOk("Version", SitePublicVersionSchema),
      304: notModified,
    },
  })
  router.openapi(version, async (c) => {
    const published = await loadPublishedSite(db)
    if (!published)
      return handleResult({
        c,
        result: fail({
          error: Code.NOT_PUBLISHED,
          msg: "The site has not been published yet",
        }),
        ...opts,
      })
    const etag = etagFor(published.contentHash)
    c.header("ETag", etag)
    c.header("Cache-Control", CACHE_CONTROL)
    if (isNotModified(c.req.header("if-none-match"), etag))
      return c.body(null, 304)
    return handleResult({
      c,
      result: ok({ data: projectVersion(published) }),
      ...opts,
    })
  })

  const site = createRoute({
    method: "get",
    path: "/public/site/{locale}",
    operationId: "publicGetSite",
    tags: ["public-site"],
    summary: "The published site document for one locale",
    request: { params: localeParams },
    responses: {
      ...base,
      200: jsonOk("Site", SitePublicSiteSchema),
      304: notModified,
    },
  })
  router.openapi(site, async (c) => {
    const locale = c.req.valid("param").locale
    const published = await loadPublishedSite(db)
    if (!published)
      return handleResult({
        c,
        result: fail({
          error: Code.NOT_PUBLISHED,
          msg: "The site has not been published yet",
        }),
        ...opts,
      })
    const etag = etagFor(published.contentHash, locale)
    c.header("ETag", etag)
    c.header("Cache-Control", CACHE_CONTROL)
    if (isNotModified(c.req.header("if-none-match"), etag))
      return c.body(null, 304)
    return handleResult({
      c,
      result: ok({
        data: projectSiteSnapshot(published, locale, mediaBase()),
      }),
      ...opts,
    })
  })

  const plans = createRoute({
    method: "get",
    path: "/public/plans",
    operationId: "publicGetPlans",
    tags: ["public-site"],
    summary: "The plan cards the live site shows, in one locale",
    request: { query: plansQuery },
    responses: {
      ...base,
      200: jsonOk("Plans", SitePublicPlansSchema),
      304: notModified,
    },
  })
  router.openapi(plans, async (c) => {
    const locale = c.req.valid("query").locale ?? "en"
    const published = await loadPublishedSite(db)
    if (!published)
      return handleResult({
        c,
        result: fail({
          error: Code.NOT_PUBLISHED,
          msg: "The site has not been published yet",
        }),
        ...opts,
      })
    const etag = etagFor(published.contentHash, `plans-${locale}`)
    c.header("ETag", etag)
    c.header("Cache-Control", CACHE_CONTROL)
    if (isNotModified(c.req.header("if-none-match"), etag))
      return c.body(null, 304)
    return handleResult({
      c,
      result: ok({ data: projectPlans(published, locale, mediaBase()) }),
      ...opts,
    })
  })

  return router
}

export const publicSiteRoutes = createPublicSiteRoutes()
