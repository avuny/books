import { z } from "@avuny/zod"
import {
  SidebarOverrideKind,
  SidebarOverrideSchema,
} from "../sidebar/overrides.js"

/** Sidebar override editor (A3-02). The override shape itself lives with the resolver. */

export const PlatformSidebarOverrideErrorCode = {
  /** The key is not in the registry. Only registry keys can carry an override. */
  UNKNOWN_KEY: "UNKNOWN_KEY",
  OVERRIDE_NOT_FOUND: "OVERRIDE_NOT_FOUND",
} as const
export type PlatformSidebarOverrideErrorCode =
  (typeof PlatformSidebarOverrideErrorCode)[keyof typeof PlatformSidebarOverrideErrorCode]

export const PlatformSidebarOverrideItemSchema = SidebarOverrideSchema.extend({
  /** The registry no longer has this key; the tenant app ignores the row. */
  stale: z.boolean(),
  updatedAt: z.string(),
  updatedBy: z.string().nullable(),
})
export type PlatformSidebarOverrideItem = z.infer<
  typeof PlatformSidebarOverrideItemSchema
>

export const PlatformSidebarOverridesSchema = z.object({
  overrides: z.array(PlatformSidebarOverrideItemSchema),
})
export type PlatformSidebarOverrides = z.infer<
  typeof PlatformSidebarOverridesSchema
>

export const PlatformSidebarOverrideParamsSchema = z.object({
  kind: SidebarOverrideKind,
  name: z.string().min(1),
})
