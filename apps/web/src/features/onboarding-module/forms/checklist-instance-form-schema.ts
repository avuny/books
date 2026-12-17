import { z } from "@avuny/zod"
import { CHECKLIST_INSTANCE_NOTES_MAX_LENGTH } from "@avuny/contracts/onboarding"

import type {
  CreateChecklistInstanceInput,
  UpdateChecklistInstanceInput,
} from "../types.js"

/**
 * Already-translated validation messages for the checklist-instance form, built
 * by the container from the `onboarding` namespace (`validation.*`) and passed
 * into the schema factory (#1176). English values are byte-identical to the
 * literal the form showed before the change.
 */
export type ChecklistInstanceFormValidation = {
  dateFormat: string
  employeeRequired: string
  templateRequired: string
}

const isoDate = (validation: ChecklistInstanceFormValidation) =>
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { message: validation.dateFormat })

export function createChecklistInstanceFormSchema(
  validation: ChecklistInstanceFormValidation
) {
  const IsoDateSchema = isoDate(validation)
  return z.object({
    templateId: z.string().uuid(validation.templateRequired),
    employeeId: z.string().uuid(validation.employeeRequired),
    startDate: IsoDateSchema.optional(),
    dueDate: IsoDateSchema.nullable().optional(),
  })
}

export type ChecklistInstanceFormInput = z.input<
  ReturnType<typeof createChecklistInstanceFormSchema>
>
export type ChecklistInstanceFormValues = z.output<
  ReturnType<typeof createChecklistInstanceFormSchema>
>

export function createUpdateChecklistInstanceFormSchema(
  validation: ChecklistInstanceFormValidation
) {
  const IsoDateSchema = isoDate(validation)
  return z.object({
    dueDate: IsoDateSchema.nullable().optional(),
    notes: z
      .string()
      .trim()
      .max(CHECKLIST_INSTANCE_NOTES_MAX_LENGTH)
      .nullable()
      .optional(),
  })
}

export type UpdateChecklistInstanceFormInput = z.input<
  ReturnType<typeof createUpdateChecklistInstanceFormSchema>
>
export type UpdateChecklistInstanceFormValues = z.output<
  ReturnType<typeof createUpdateChecklistInstanceFormSchema>
>

export function getCreateChecklistInstanceDefaults(): ChecklistInstanceFormInput {
  return {
    templateId: "",
    employeeId: "",
    startDate: undefined,
    dueDate: null,
  }
}

export function getUpdateChecklistInstanceDefaults(input: {
  dueDate: string | null
  notes: string | null
}): UpdateChecklistInstanceFormInput {
  return {
    dueDate: input.dueDate,
    notes: input.notes,
  }
}

export function toCreateChecklistInstanceInput(
  values: ChecklistInstanceFormValues
): CreateChecklistInstanceInput {
  return {
    templateId: values.templateId,
    employeeId: values.employeeId,
    startDate: values.startDate,
    dueDate: values.dueDate ?? null,
  }
}

export function toUpdateChecklistInstanceInput(
  values: UpdateChecklistInstanceFormValues
): UpdateChecklistInstanceInput {
  return {
    dueDate: values.dueDate ?? null,
    notes: values.notes ?? null,
  }
}
