import { z } from "@avuny/zod"
import {
  CHECKLIST_ITEM_OWNER_ROLES,
  CHECKLIST_ITEM_TITLE_MAX_LENGTH,
  CHECKLIST_ITEM_TITLE_MIN_LENGTH,
} from "@avuny/contracts/onboarding"

import type {
  CreateChecklistTemplateItemInput,
  UpdateChecklistTemplateItemInput,
} from "../types.js"

export const ChecklistTemplateItemFormSchema = z.object({
  titleEn: z
    .string()
    .trim()
    .min(CHECKLIST_ITEM_TITLE_MIN_LENGTH)
    .max(CHECKLIST_ITEM_TITLE_MAX_LENGTH),
  titleAr: z
    .string()
    .trim()
    .min(CHECKLIST_ITEM_TITLE_MIN_LENGTH)
    .max(CHECKLIST_ITEM_TITLE_MAX_LENGTH),
  ownerRole: z.enum(CHECKLIST_ITEM_OWNER_ROLES),
  dueOffsetDays: z.coerce.number().int().min(0),
  sortOrder: z.coerce.number().int().min(0).optional(),
  isRequired: z.boolean().optional(),
})

export type ChecklistTemplateItemFormInput = z.input<
  typeof ChecklistTemplateItemFormSchema
>
export type ChecklistTemplateItemFormValues = z.output<
  typeof ChecklistTemplateItemFormSchema
>

export function getCreateChecklistTemplateItemDefaults(): ChecklistTemplateItemFormInput {
  return {
    titleEn: "",
    titleAr: "",
    ownerRole: "HR",
    dueOffsetDays: 0,
    sortOrder: undefined,
    isRequired: false,
  }
}

export function getUpdateChecklistTemplateItemDefaults(input: {
  titleEn: string
  titleAr: string
  ownerRole: (typeof CHECKLIST_ITEM_OWNER_ROLES)[number]
  dueOffsetDays: number
  sortOrder: number
  isRequired: boolean
}): ChecklistTemplateItemFormInput {
  return {
    titleEn: input.titleEn,
    titleAr: input.titleAr,
    ownerRole: input.ownerRole,
    dueOffsetDays: input.dueOffsetDays,
    sortOrder: input.sortOrder,
    isRequired: input.isRequired,
  }
}

export function toCreateChecklistTemplateItemInput(
  values: ChecklistTemplateItemFormValues,
): CreateChecklistTemplateItemInput {
  return {
    titleEn: values.titleEn,
    titleAr: values.titleAr,
    ownerRole: values.ownerRole,
    dueOffsetDays: values.dueOffsetDays,
    sortOrder: values.sortOrder,
    isRequired: values.isRequired,
  }
}

export function toUpdateChecklistTemplateItemInput(
  values: ChecklistTemplateItemFormValues,
): UpdateChecklistTemplateItemInput {
  return {
    titleEn: values.titleEn,
    titleAr: values.titleAr,
    ownerRole: values.ownerRole,
    dueOffsetDays: values.dueOffsetDays,
    sortOrder: values.sortOrder,
    isRequired: values.isRequired,
  }
}
