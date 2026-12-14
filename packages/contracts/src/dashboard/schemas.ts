import { z } from "@avuny/zod"
import {
  DASHBOARD_RANGE_PRESETS,
  DASHBOARD_SCOPES,
  DASHBOARD_WIDGET_IDS,
  DASHBOARD_WIDGET_SIZES,
} from "./constants.js"

export const DashboardOrgParamsSchema = z.object({ orgId: z.string().uuid() })

export const DashboardWidgetParamsSchema = DashboardOrgParamsSchema.extend({
  /** A string so an unknown id answers 404 after the membership check, not a 400 that leaks nothing but also hides the 403 order. */
  widgetId: z.string().min(1).max(64),
})

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD")

/** `from` and `to` are inclusive whole days in the organization timezone (SPEC 4). */
export const DashboardWidgetQuerySchema = z.object({
  range: z.enum(DASHBOARD_RANGE_PRESETS).default("this_month"),
  from: isoDate.optional(),
  to: isoDate.optional(),
  compare: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
})
export type DashboardWidgetQuery = z.infer<typeof DashboardWidgetQuerySchema>

export const DashboardLayoutItemSchema = z.object({
  id: z.enum(DASHBOARD_WIDGET_IDS),
  size: z.enum(DASHBOARD_WIDGET_SIZES),
})
export type DashboardLayoutItem = z.infer<typeof DashboardLayoutItemSchema>

/** Widget ids this caller may see, in display order. Carries no numbers (SPEC 6.1). */
export const DashboardLayoutSchema = z.object({
  widgets: z.array(DashboardLayoutItemSchema),
})
export type DashboardLayout = z.infer<typeof DashboardLayoutSchema>

/** Envelope every widget response carries. `data` is widget specific and added per phase. */
export const DashboardWidgetResponseSchema = z.object({
  id: z.enum(DASHBOARD_WIDGET_IDS),
  scope: z.enum(DASHBOARD_SCOPES),
  data: z.record(z.string(), z.unknown()),
})
export type DashboardWidgetResponse = z.infer<
  typeof DashboardWidgetResponseSchema
>
