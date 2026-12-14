
import { z } from "@avuny/zod"
import {
  CERTIFICATION_NAME_MAX_LENGTH,
  CERTIFICATION_NUMBER_MAX_LENGTH,
} from "@avuny/contracts/training"

import type {
  CreateCertificationInput,
  UpdateCertificationInput,
} from "../types.js"

const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { message: "Date must be YYYY-MM-DD" })

/** An empty date input means "no expiry" (or the course-validity default). */
const OptionalIsoDateSchema = z.union([IsoDateSchema, z.literal(""), z.null()])

/** An empty combobox value means "no course" (name snapshot only). */
const CourseIdSchema = z
  .union([z.string().uuid(), z.literal(""), z.null()])
  .optional()

const certificationFields = {
  nameEn: z
    .string()
    .trim()
    .max(CERTIFICATION_NAME_MAX_LENGTH)
    .nullable()
    .optional(),
  nameAr: z
    .string()
    .trim()
    .max(CERTIFICATION_NAME_MAX_LENGTH)
    .nullable()
    .optional(),
  certificateNumber: z
    .string()
    .trim()
    .max(CERTIFICATION_NUMBER_MAX_LENGTH)
    .nullable()
    .optional(),
  issuedOn: IsoDateSchema,
  expiresOn: OptionalIsoDateSchema,
}

export const CertificationFormSchema = z
  .object({
    employeeId: z.string().uuid(),
    courseId: CourseIdSchema,
    ...certificationFields,
  })
  .refine(
    (v) =>
      Boolean(v.courseId) ||
      Boolean(v.nameEn?.trim()) ||
      Boolean(v.nameAr?.trim()),
    { message: "Give a course or a certificate name" },
  )
  .refine(
    (v) => !v.expiresOn || v.expiresOn >= v.issuedOn,
    { message: "Expiry must not precede the issue date" },
  )

export type CertificationFormInput = z.input<typeof CertificationFormSchema>
export type CertificationFormValues = z.output<typeof CertificationFormSchema>

export const UpdateCertificationFormSchema = z
  .object(certificationFields)
  .refine((v) => !v.expiresOn || v.expiresOn >= v.issuedOn, {
    message: "Expiry must not precede the issue date",
  })

export type UpdateCertificationFormInput = z.input<
  typeof UpdateCertificationFormSchema
>
export type UpdateCertificationFormValues = z.output<
  typeof UpdateCertificationFormSchema
>

export function getCreateCertificationDefaults(): CertificationFormInput {
  return {
    employeeId: "",
    courseId: "",
    nameEn: null,
    nameAr: null,
    certificateNumber: null,
    issuedOn: "",
    expiresOn: "",
  }
}

export function getUpdateCertificationDefaults(input: {
  nameEn: string | null
  nameAr: string | null
  certificateNumber: string | null
  issuedOn: string
  expiresOn: string | null
}): UpdateCertificationFormInput {
  return {
    nameEn: input.nameEn,
    nameAr: input.nameAr,
    certificateNumber: input.certificateNumber,
    issuedOn: input.issuedOn,
    expiresOn: input.expiresOn ?? "",
  }
}

const emptyToNull = (v: string | null | undefined): string | null =>
  v && v.trim() !== "" ? v : null

export function toCreateCertificationInput(
  values: CertificationFormValues,
): CreateCertificationInput {
  return {
    employeeId: values.employeeId,
    courseId: values.courseId ? values.courseId : null,
    nameEn: emptyToNull(values.nameEn),
    nameAr: emptyToNull(values.nameAr),
    certificateNumber: emptyToNull(values.certificateNumber),
    issuedOn: values.issuedOn,
    // Omitted (not null) expiry defaults server-side to issuedOn +
    // course validityMonths when course-linked (D-TRN-6).
    expiresOn: values.expiresOn ? values.expiresOn : undefined,
  }
}

export function toUpdateCertificationInput(
  values: UpdateCertificationFormValues,
): UpdateCertificationInput {
  return {
    nameEn: emptyToNull(values.nameEn),
    nameAr: emptyToNull(values.nameAr),
    certificateNumber: emptyToNull(values.certificateNumber),
    issuedOn: values.issuedOn,
    expiresOn: values.expiresOn ? values.expiresOn : null,
  }
}
