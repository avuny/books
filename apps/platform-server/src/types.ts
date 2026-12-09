import type { Logger, LogLevel } from "./lib/logger.js"
import type { R2BucketLike } from "./api/modules/platform-site/site-media.store.js"

/** Worker bindings: vars and secrets from wrangler.jsonc / .dev.vars. */
export type Bindings = {
  ENVIRONMENT?: string
  LOG_LEVEL?: LogLevel
  /**
   * R2 bucket for landing media (A8-01b). Absent until the bucket exists and is bound in
   * wrangler.jsonc, which is the owner's step; the media routes answer 503 until then rather than
   * pretending an upload worked.
   */
  SITE_MEDIA?: R2BucketLike
}

/** Per-request variables set by middleware (`requestId` comes from hono/request-id). */
export type Variables = {
  logger: Logger
}

export type AppEnv = {
  Bindings: Bindings
  Variables: Variables
}
