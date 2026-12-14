import { z } from "@avuny/zod"
import { SidebarHeadingType, SidebarOptionName } from "./constants.js"

export const SidebarOrgParamsSchema = z.object({
  orgId: z.string().uuid(),
})
export type SidebarOrgParams = z.infer<typeof SidebarOrgParamsSchema>

export const SidebarOptionDtoSchema = z.object({
  id: z.string(),
  name: z.enum(SidebarOptionName),
  label: z.string(),
  icon: z.string().nullable(),
  path: z.string(),
  /**
   * Present when the option is shown but cannot be used because the plan does not include its
   * module. Absent means a normal, usable entry, so a client that ignores the field keeps working.
   */
  locked: z
    .object({
      module: z.string(),
      /** The cheapest public plan that includes the module, when the catalog knows one. */
      plan: z.string().optional(),
    })
    .optional(),
})
export type SidebarOptionDto = z.infer<typeof SidebarOptionDtoSchema>

export const SidebarOptionsDtoSchema = z.array(SidebarOptionDtoSchema)

export const SidebarItemDtoSchema = z.object({
  id: z.string(),
  name: z.enum(SidebarHeadingType),
  label: z.string(),
  icon: z.string().nullable().optional(),
  options: SidebarOptionsDtoSchema,
})
export type SidebarItemDto = z.infer<typeof SidebarItemDtoSchema>

export const SidebarDtoSchema = z.array(SidebarItemDtoSchema)
export type SidebarDto = z.infer<typeof SidebarDtoSchema>
