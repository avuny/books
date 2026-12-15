import { z } from "@avuny/zod"
import {
  CHECKLIST_TEMPLATE_DESCRIPTION_MAX_LENGTH,
  CHECKLIST_TEMPLATE_NAME_MAX_LENGTH,
  CHECKLIST_TEMPLATE_NAME_MIN_LENGTH,
  CHECKLIST_TEMPLATE_TYPES,
} from "@avuny/contracts/onboarding"

import type {
  CreateChecklistTemplateInput,
  UpdateChecklistTemplateInput,
} from "../types.js"

export const ChecklistTemplateFormSchema = z.object({
  type: z.enum(CHECKLIST_TEMPLATE_TYPES),
  nameEn: z
    .string()
    .trim()
    .min(CHECKLIST_TEMPLATE_NAME_MIN_LENGTH)
    .max(CHECKLIST_TEMPLATE_NAME_MAX_LENGTH),
  nameAr: z
    .string()
    .trim()
    .min(CHECKLIST_TEMPLATE_NAME_MIN_LENGTH)
    .max(CHECKLIST_TEMPLATE_NAME_MAX_LENGTH),
  descriptionEn: z
    .string()
    .trim()
    .max(CHECKLIST_TEMPLATE_DESCRIPTION_MAX_LENGTH)
    .nullable()
    .optional(),
  descriptionAr: z
    .string()
    .trim()
    .max(CHECKLIST_TEMPLATE_DESCRIPTION_MAX_LENGTH)
    .nullable()
    .optional(),
  isActive: z.boolean().optional(),
})

export type ChecklistTemplateFormInput = z.input<
  typeof ChecklistTemplateFormSchema
>
export type ChecklistTemplateFormValues = z.output<
  typeof ChecklistTemplateFormSchema
>

export function getCreateChecklistTemplateDefaults(): ChecklistTemplateFormInput {
  return {
    type: "ONBOARDING",
    nameEn: "",
    nameAr: "",
    descriptionEn: null,
    descriptionAr: null,
    isActive: true,
  }
}

export function getUpdateChecklistTemplateDefaults(input: {
  type: (typeof CHECKLIST_TEMPLATE_TYPES)[number]
  nameEn: string
  nameAr: string
  descriptionEn: string | null
  descriptionAr: string | null
  isActive: boolean
}): ChecklistTemplateFormInput {
  return {
    type: input.type,
    nameEn: input.nameEn,
    nameAr: input.nameAr,
    descriptionEn: input.descriptionEn,
    descriptionAr: input.descriptionAr,
    isActive: input.isActive,
  }
}

export function toCreateChecklistTemplateInput(
  values: ChecklistTemplateFormValues,
): CreateChecklistTemplateInput {
  return {
    type: values.type,
    nameEn: values.nameEn,
    nameAr: values.nameAr,
    descriptionEn: values.descriptionEn ?? null,
    descriptionAr: values.descriptionAr ?? null,
    isActive: values.isActive,
  }
}

export function toUpdateChecklistTemplateInput(
  values: ChecklistTemplateFormValues,
): UpdateChecklistTemplateInput {
  return {
    nameEn: values.nameEn,
    nameAr: values.nameAr,
    descriptionEn: values.descriptionEn ?? null,
    descriptionAr: values.descriptionAr ?? null,
    isActive: values.isActive,
  }
}
