
import { z } from "@avuny/zod"
import {
  COURSE_CODE_MAX_LENGTH,
  COURSE_CODE_MIN_LENGTH,
  COURSE_DESCRIPTION_MAX_LENGTH,
  COURSE_DURATION_MINUTES_MAX,
  COURSE_DURATION_MINUTES_MIN,
  COURSE_NAME_MAX_LENGTH,
  COURSE_NAME_MIN_LENGTH,
  COURSE_PROVIDER_NAME_MAX_LENGTH,
  COURSE_STATUSES,
  COURSE_VALIDITY_MONTHS_MAX,
  COURSE_VALIDITY_MONTHS_MIN,
} from "@avuny/contracts/training"

import type { CreateCourseInput, UpdateCourseInput } from "../types.js"

/**
 * Optional whole-number field kept as text in the form (empty means
 * "no validity period"); parsed to a number or null in the mappers.
 */
const OptionalMonthsSchema = z
  .string()
  .trim()
  .regex(/^\d*$/, { message: "Months must be a whole number" })
  .refine(
    (v) =>
      v === "" ||
      (Number(v) >= COURSE_VALIDITY_MONTHS_MIN &&
        Number(v) <= COURSE_VALIDITY_MONTHS_MAX),
    { message: "Months out of range" },
  )

const courseFields = {
  code: z
    .string()
    .trim()
    .min(COURSE_CODE_MIN_LENGTH)
    .max(COURSE_CODE_MAX_LENGTH),
  nameEn: z
    .string()
    .trim()
    .min(COURSE_NAME_MIN_LENGTH)
    .max(COURSE_NAME_MAX_LENGTH),
  nameAr: z
    .string()
    .trim()
    .min(COURSE_NAME_MIN_LENGTH)
    .max(COURSE_NAME_MAX_LENGTH),
  descriptionEn: z
    .string()
    .trim()
    .max(COURSE_DESCRIPTION_MAX_LENGTH)
    .nullable()
    .optional(),
  descriptionAr: z
    .string()
    .trim()
    .max(COURSE_DESCRIPTION_MAX_LENGTH)
    .nullable()
    .optional(),
  durationMinutes: z.coerce
    .number()
    .int()
    .min(COURSE_DURATION_MINUTES_MIN)
    .max(COURSE_DURATION_MINUTES_MAX),
  providerName: z
    .string()
    .trim()
    .max(COURSE_PROVIDER_NAME_MAX_LENGTH)
    .nullable()
    .optional(),
  mandatory: z.boolean().optional(),
  validityMonths: OptionalMonthsSchema,
}

export const CourseFormSchema = z.object(courseFields)

export type CourseFormInput = z.input<typeof CourseFormSchema>
export type CourseFormValues = z.output<typeof CourseFormSchema>

export const UpdateCourseFormSchema = z.object({
  ...courseFields,
  status: z.enum(COURSE_STATUSES).optional(),
})

export type UpdateCourseFormInput = z.input<typeof UpdateCourseFormSchema>
export type UpdateCourseFormValues = z.output<typeof UpdateCourseFormSchema>

export function getCreateCourseDefaults(): CourseFormInput {
  return {
    code: "",
    nameEn: "",
    nameAr: "",
    descriptionEn: null,
    descriptionAr: null,
    durationMinutes: 60,
    providerName: null,
    mandatory: false,
    validityMonths: "",
  }
}

export function getUpdateCourseDefaults(input: {
  code: string
  nameEn: string
  nameAr: string
  descriptionEn: string | null
  descriptionAr: string | null
  durationMinutes: number
  providerName: string | null
  mandatory: boolean
  validityMonths: number | null
}): UpdateCourseFormInput {
  return {
    code: input.code,
    nameEn: input.nameEn,
    nameAr: input.nameAr,
    descriptionEn: input.descriptionEn,
    descriptionAr: input.descriptionAr,
    durationMinutes: input.durationMinutes,
    providerName: input.providerName,
    mandatory: input.mandatory,
    validityMonths:
      input.validityMonths === null ? "" : String(input.validityMonths),
    status: undefined,
  }
}

const emptyToNull = (v: string | null | undefined): string | null =>
  v && v.trim() !== "" ? v : null

export function toCreateCourseInput(
  values: CourseFormValues,
): CreateCourseInput {
  return {
    code: values.code,
    nameEn: values.nameEn,
    nameAr: values.nameAr,
    descriptionEn: emptyToNull(values.descriptionEn),
    descriptionAr: emptyToNull(values.descriptionAr),
    durationMinutes: values.durationMinutes,
    providerName: emptyToNull(values.providerName),
    mandatory: values.mandatory ?? false,
    validityMonths:
      values.validityMonths === "" ? null : Number(values.validityMonths),
  }
}

export function toUpdateCourseInput(
  values: UpdateCourseFormValues,
): UpdateCourseInput {
  return {
    code: values.code,
    nameEn: values.nameEn,
    nameAr: values.nameAr,
    descriptionEn: emptyToNull(values.descriptionEn),
    descriptionAr: emptyToNull(values.descriptionAr),
    durationMinutes: values.durationMinutes,
    providerName: emptyToNull(values.providerName),
    mandatory: values.mandatory ?? false,
    validityMonths:
      values.validityMonths === "" ? null : Number(values.validityMonths),
    status: values.status,
  }
}
