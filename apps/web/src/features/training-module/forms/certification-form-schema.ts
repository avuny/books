import { z } from "@avuny/zod"
import {
  CERTIFICATION_NAME_MAX_LENGTH,
  CERTIFICATION_NUMBER_MAX_LENGTH,
} from "@avuny/contracts/training"

import type {
  CreateCertificationInput,
  UpdateCertificationInput,
} from "../types.js"

/**
 * Already-translated validation messages for the certification form, built by
 * the container from the `training` namespace (`validation.*`) and passed into
 * the schema factory (#1176). The schema takes only strings: no `t()`, no
 * locale branch, and no code naming any locale. The English values are
 * byte-identical to the literals this form showed before the change; only the
 * Arabic values are new.
 */
export type CertificationFormValidation = {
  dateFormat: string
  courseOrName: string
  expiryBeforeIssue: string
  employeeRequired: string
}

/**
 * The fields both forms share. An empty date input means "no expiry" (or the
 * course-validity default).
 */
function certificationFields(validation: CertificationFormValidation) {
  const isoDate = z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, { message: validation.dateFormat })
  const optionalIsoDate = z.union([isoDate, z.literal(""), z.null()])
  return {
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
    issuedOn: isoDate,
    expiresOn: optionalIsoDate,
  }
}

/** An empty combobox value means "no course" (name snapshot only). */
const courseIdSchema = z
  .union([z.string().uuid(), z.literal(""), z.null()])
  .optional()

export function createCertificationFormSchema(
  validation: CertificationFormValidation
) {
  return z
    .object({
      employeeId: z.string().uuid(validation.employeeRequired),
      courseId: courseIdSchema,
      ...certificationFields(validation),
    })
    .refine(
      (v) =>
        Boolean(v.courseId) ||
        Boolean(v.nameEn?.trim()) ||
        Boolean(v.nameAr?.trim()),
      { message: validation.courseOrName }
    )
    .refine((v) => !v.expiresOn || v.expiresOn >= v.issuedOn, {
      message: validation.expiryBeforeIssue,
    })
}

export type CertificationFormInput = z.input<
  ReturnType<typeof createCertificationFormSchema>
>
export type CertificationFormValues = z.output<
  ReturnType<typeof createCertificationFormSchema>
>

export function createUpdateCertificationFormSchema(
  validation: CertificationFormValidation
) {
  return z
    .object(certificationFields(validation))
    .refine((v) => !v.expiresOn || v.expiresOn >= v.issuedOn, {
      message: validation.expiryBeforeIssue,
    })
}

export type UpdateCertificationFormInput = z.input<
  ReturnType<typeof createUpdateCertificationFormSchema>
>
export type UpdateCertificationFormValues = z.output<
  ReturnType<typeof createUpdateCertificationFormSchema>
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
  values: CertificationFormValues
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
  values: UpdateCertificationFormValues
): UpdateCertificationInput {
  return {
    nameEn: emptyToNull(values.nameEn),
    nameAr: emptyToNull(values.nameAr),
    certificateNumber: emptyToNull(values.certificateNumber),
    issuedOn: values.issuedOn,
    expiresOn: values.expiresOn ? values.expiresOn : null,
  }
}
