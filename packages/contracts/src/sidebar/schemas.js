import { z } from "@avuny/zod";
import { SidebarHeadingType, SidebarOptionName } from "./constants.js";
export const SidebarOrgParamsSchema = z.object({
    orgId: z.string().uuid(),
});
export const SidebarOptionDtoSchema = z.object({
    id: z.string(),
    name: z.enum(SidebarOptionName),
    label: z.string(),
    icon: z.string().nullable(),
    path: z.string(),
});
export const SidebarOptionsDtoSchema = z.array(SidebarOptionDtoSchema);
export const SidebarItemDtoSchema = z.object({
    id: z.string(),
    name: z.enum(SidebarHeadingType),
    label: z.string(),
    icon: z.string().nullable().optional(),
    options: SidebarOptionsDtoSchema,
});
export const SidebarDtoSchema = z.array(SidebarItemDtoSchema);
