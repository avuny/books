import { z } from "@avuny/zod"
import { MODE_IDS, MODE_PLATFORMS } from "./constants.js"

/* ---------- identifiers ---------- */

export const ModeIdSchema = z.enum(MODE_IDS)
export const ModePlatformSchema = z.enum(MODE_PLATFORMS)

/** Query of the navigation endpoint (P3): which client is asking. */
export const ModePlatformQuerySchema = z.object({
  platform: ModePlatformSchema.default("web"),
})
export type ModePlatformQuery = z.infer<typeof ModePlatformQuerySchema>
