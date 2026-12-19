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

/**
 * Already-translated validation messages for the checklist-template form,
 * built by the container from the `onboarding` namespace (`validation.*`) and
 * passed into the schema factory (#1176, #1788). The schema takes only
 * strings: no `t()`, no locale branch, and no code naming any locale.
 */
export type ChecklistTemplateFormValidation = {
  nameRequired: string
}

export function createChecklistTemplateFormSchema(
  validation: ChecklistTemplateFormValidation
) {
  return z.object({
    type: z.enum(CHECKLIST_TEMPLATE_TYPES),
    nameEn: z
      .string()
      .trim()
      .min(CHECKLIST_TEMPLATE_NAME_MIN_LENGTH, validation.nameRequired)
      .max(CHECKLIST_TEMPLATE_NAME_MAX_LENGTH),
    nameAr: z
      .string()
      .trim()
      .min(CHECKLIST_TEMPLATE_NAME_MIN_LENGTH, validation.nameRequired)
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
}

export type ChecklistTemplateFormInput = z.input<
  ReturnType<typeof createChecklistTemplateFormSchema>
>
export type ChecklistTemplateFormValues = z.output<
  ReturnType<typeof createChecklistTemplateFormSchema>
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
  values: ChecklistTemplateFormValues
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
  values: ChecklistTemplateFormValues
): UpdateChecklistTemplateInput {
  return {
    nameEn: values.nameEn,
    nameAr: values.nameAr,
    descriptionEn: values.descriptionEn ?? null,
    descriptionAr: values.descriptionAr ?? null,
    isActive: values.isActive,
  }
}
