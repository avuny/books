import { z } from "@avuny/zod"

import type {
  CreateJobOpeningInput,
  UpdateJobOpeningInput,
} from "../types.js"

export const JobOpeningFormSchema = z.object({
  positionId: z.string().uuid(),
  headcount: z.coerce.number().int().min(1).nullable().optional(),
  descriptionEn: z.string().max(2000).nullable().optional(),
  descriptionAr: z.string().max(2000).nullable().optional(),
})

export type JobOpeningFormInput = z.input<typeof JobOpeningFormSchema>
export type JobOpeningFormValues = z.output<typeof JobOpeningFormSchema>

export function getCreateJobOpeningDefaults(): JobOpeningFormInput {
  return {
    positionId: "",
    headcount: null,
    descriptionEn: null,
    descriptionAr: null,
  }
}

export function getUpdateJobOpeningDefaults(input: {
  positionId: string
  headcount: number | null
  descriptionEn: string | null
  descriptionAr: string | null
}): JobOpeningFormInput {
  return {
    positionId: input.positionId,
    headcount: input.headcount,
    descriptionEn: input.descriptionEn,
    descriptionAr: input.descriptionAr,
  }
}

export function toCreateJobOpeningInput(
  values: JobOpeningFormValues,
): CreateJobOpeningInput {
  return {
    positionId: values.positionId,
    headcount: values.headcount ?? null,
    descriptionEn: values.descriptionEn ?? null,
    descriptionAr: values.descriptionAr ?? null,
  }
}

export function toUpdateJobOpeningInput(
  values: JobOpeningFormValues,
): UpdateJobOpeningInput {
  return {
    positionId: values.positionId,
    headcount: values.headcount ?? null,
    descriptionEn: values.descriptionEn ?? null,
    descriptionAr: values.descriptionAr ?? null,
  }
}
