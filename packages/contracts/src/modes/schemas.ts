import { z } from "@avuny/zod"
import { MODE_ID_PATTERN, MODE_PLATFORMS } from "./constants.js"

/* ---------- identifiers ---------- */

/**
 * A mode id is a validated string, not a closed enum (#1192): which modes exist is organization
 * data. The pattern rejects a malformed id; membership of the organization's catalog is checked
 * where the catalog is loaded (`findInvalidStatement` takes `knownModeIds`).
 */
export const ModeIdSchema = z
  .string()
  .regex(MODE_ID_PATTERN, "invalid mode id")
export const ModePlatformSchema = z.enum(MODE_PLATFORMS)

/** Query of the navigation endpoint (P3): which client is asking. */
export const ModePlatformQuerySchema = z.object({
  platform: ModePlatformSchema.default("web"),
})
export type ModePlatformQuery = z.infer<typeof ModePlatformQuerySchema>
