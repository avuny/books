import { z } from "@avuny/zod"
import { CHECKLIST_INSTANCE_NOTES_MAX_LENGTH } from "@avuny/contracts/onboarding"

import type {
  CreateChecklistInstanceInput,
  UpdateChecklistInstanceInput,
} from "../types.js"

const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { message: "Date must be YYYY-MM-DD" })

export const ChecklistInstanceFormSchema = z.object({
  templateId: z.string().uuid(),
  employeeId: z.string().uuid(),
  startDate: IsoDateSchema.optional(),
  dueDate: IsoDateSchema.nullable().optional(),
})

export type ChecklistInstanceFormInput = z.input<
  typeof ChecklistInstanceFormSchema
>
export type ChecklistInstanceFormValues = z.output<
  typeof ChecklistInstanceFormSchema
>

export const UpdateChecklistInstanceFormSchema = z.object({
  dueDate: IsoDateSchema.nullable().optional(),
  notes: z
    .string()
    .trim()
    .max(CHECKLIST_INSTANCE_NOTES_MAX_LENGTH)
    .nullable()
    .optional(),
})

export type UpdateChecklistInstanceFormInput = z.input<
  typeof UpdateChecklistInstanceFormSchema
>
export type UpdateChecklistInstanceFormValues = z.output<
  typeof UpdateChecklistInstanceFormSchema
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
  values: ChecklistInstanceFormValues,
): CreateChecklistInstanceInput {
  return {
    templateId: values.templateId,
    employeeId: values.employeeId,
    startDate: values.startDate,
    dueDate: values.dueDate ?? null,
  }
}

export function toUpdateChecklistInstanceInput(
  values: UpdateChecklistInstanceFormValues,
): UpdateChecklistInstanceInput {
  return {
    dueDate: values.dueDate ?? null,
    notes: values.notes ?? null,
  }
}
