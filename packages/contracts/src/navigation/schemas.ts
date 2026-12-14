import { z } from "@avuny/zod"
import { PRODUCT_MODULE_KEYS } from "../modules/product-modules.js"
import { MODULE_LIST } from "../modules/derive.js"
import {
  MODE_LAYOUTS,
  MODE_PLATFORMS,
  ModeIdSchema,
} from "../modes/index.js"

/* ---------- navigation DTOs (P3, SPEC 7.1) ---------- */

const ModuleKeySchema = z.enum(MODULE_LIST.map((m) => m.key) as [string, ...string[]])

/** Labels are resolved to the request locale by the server, like the sidebar DTOs. */
export const NavigationDestinationDtoSchema = z.object({
  id: z.string(),
  module: ModuleKeySchema,
  /** Derived from MODULES[module].product at resolve time; never stored on the registry entry. */
  product: z.enum(PRODUCT_MODULE_KEYS),
  /** Org-relative canonical route; the business route never depends on the active mode. */
  route: z.string(),
  label: z.string(),
  icon: z.string(),
  offline: z.enum(["online_only", "offline_read", "offline_write_queue"]).optional(),
  /**
   * Present when the destination is shown but cannot be used because the plan does not include its
   * product module. Absent means a usable destination.
   */
  locked: z
    .object({
      module: z.string(),
      plan: z.string().optional(),
    })
    .optional(),
})
export type NavigationDestinationDto = z.infer<typeof NavigationDestinationDtoSchema>

export const NavigationSectionDtoSchema = z.object({
  id: z.string(),
  label: z.string(),
  destinations: z.array(NavigationDestinationDtoSchema),
})
export type NavigationSectionDto = z.infer<typeof NavigationSectionDtoSchema>

export const NavigationModeDtoSchema = z.object({
  id: ModeIdSchema,
  label: z.string(),
  description: z.string(),
  icon: z.string(),
  layout: z.enum(MODE_LAYOUTS),
  /** Landing destination: the registry home when it survives the gates, else the first destination. */
  home: z.string(),
  sections: z.array(NavigationSectionDtoSchema),
  /** Phone bottom navigation (<= 5); the rest of the mode's destinations are in mobileMoreDestinationIds. */
  mobilePrimaryDestinationIds: z.array(z.string()),
  mobileMoreDestinationIds: z.array(z.string()),
})
export type NavigationModeDto = z.infer<typeof NavigationModeDtoSchema>

/** Resolved navigation for one member in one organization on one platform. */
export const NavigationResolutionSchema = z.object({
  platform: z.enum(MODE_PLATFORMS),
  modes: z.array(NavigationModeDtoSchema),
  /** Global Settings/Overview-style destinations, outside operational modes (SPEC 6.4). */
  globals: z.array(NavigationDestinationDtoSchema),
})
export type NavigationResolution = z.infer<typeof NavigationResolutionSchema>

/** GET /organizations/{orgId}/navigation response payload. */
export const NavigationResponseSchema = NavigationResolutionSchema.extend({
  orgId: z.string().uuid(),
  /** Entitlement snapshot version the resolution was computed from, when available. */
  version: z.number().int().min(0).optional(),
})
export type NavigationResponse = z.infer<typeof NavigationResponseSchema>
