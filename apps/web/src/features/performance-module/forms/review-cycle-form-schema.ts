import { z } from "@avuny/zod"
import {
  REVIEW_CYCLE_NAME_MAX_LENGTH,
  REVIEW_CYCLE_NAME_MIN_LENGTH,
  REVIEW_CYCLE_STATUSES,
} from "@avuny/contracts/performance"

import type {
  CreateReviewCycleInput,
  ReviewCycleStatus,
  UpdateReviewCycleInput,
} from "../types.js"

const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { message: "Date must be YYYY-MM-DD" })

/** An empty combobox value means "no template" (D-PERF-3: a cycle is created before its template). */
const TemplateIdSchema = z
  .union([z.string().uuid(), z.literal(""), z.null()])
  .optional()

export const ReviewCycleFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(REVIEW_CYCLE_NAME_MIN_LENGTH)
    .max(REVIEW_CYCLE_NAME_MAX_LENGTH),
  periodStart: IsoDateSchema,
  periodEnd: IsoDateSchema,
})

export type ReviewCycleFormInput = z.input<typeof ReviewCycleFormSchema>
export type ReviewCycleFormValues = z.output<typeof ReviewCycleFormSchema>

export const UpdateReviewCycleFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(REVIEW_CYCLE_NAME_MIN_LENGTH)
    .max(REVIEW_CYCLE_NAME_MAX_LENGTH)
    .optional(),
  periodStart: IsoDateSchema.optional(),
  periodEnd: IsoDateSchema.optional(),
  templateId: TemplateIdSchema,
  status: z.enum(REVIEW_CYCLE_STATUSES).optional(),
})

export type UpdateReviewCycleFormInput = z.input<
  typeof UpdateReviewCycleFormSchema
>
export type UpdateReviewCycleFormValues = z.output<
  typeof UpdateReviewCycleFormSchema
>

export function getCreateReviewCycleDefaults(): ReviewCycleFormInput {
  return {
    name: "",
    periodStart: "",
    periodEnd: "",
  }
}

export function getUpdateReviewCycleDefaults(input: {
  name: string
  periodStart: string
  periodEnd: string
  templateId: string | null
  status: ReviewCycleStatus
}): UpdateReviewCycleFormInput {
  return {
    name: input.name,
    periodStart: input.periodStart,
    periodEnd: input.periodEnd,
    templateId: input.templateId ?? "",
    status: input.status,
  }
}

export function toCreateReviewCycleInput(
  values: ReviewCycleFormValues,
): CreateReviewCycleInput {
  return {
    name: values.name,
    periodStart: values.periodStart,
    periodEnd: values.periodEnd,
  }
}

export function toUpdateReviewCycleInput(
  values: UpdateReviewCycleFormValues,
  currentStatus: ReviewCycleStatus,
): UpdateReviewCycleInput {
  return {
    name: values.name,
    periodStart: values.periodStart,
    periodEnd: values.periodEnd,
    templateId: values.templateId === "" ? null : values.templateId,
    status: values.status === currentStatus ? undefined : values.status,
  }
}
