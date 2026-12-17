import { z } from "@avuny/zod"
import {
  TRAINING_SESSION_CAPACITY_MAX,
  TRAINING_SESSION_CAPACITY_MIN,
  TRAINING_SESSION_LOCATION_MAX_LENGTH,
  TRAINING_SESSION_STATUSES,
  TRAINING_SESSION_TITLE_MAX_LENGTH,
  TRAINING_SESSION_TRAINER_NAME_MAX_LENGTH,
} from "@avuny/contracts/training"

import type {
  CreateTrainingSessionInput,
  UpdateTrainingSessionInput,
} from "../types.js"

/**
 * Already-translated validation messages for the session form, built by the
 * container from the `training` namespace (`validation.*`) and passed into the
 * schema factory (#1176). The schema takes only strings: no `t()`, no locale
 * branch, and no code naming any locale. English values are byte-identical to
 * the literals the form showed before the change.
 */
export type SessionFormValidation = {
  courseRequired: string
  dateTimeRequired: string
  endAfterStart: string
}

function sessionFields(validation: SessionFormValidation) {
  /** A datetime-local value ("YYYY-MM-DDTHH:mm"); converted to an instant in the mappers. */
  const localDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/, {
    message: validation.dateTimeRequired,
  })
  /** An empty combobox value means "no trainer employee" (free-text name instead). */
  const trainerEmployeeId = z
    .union([z.string().uuid(), z.literal(""), z.null()])
    .optional()
  return {
    titleEn: z
      .string()
      .trim()
      .max(TRAINING_SESSION_TITLE_MAX_LENGTH)
      .nullable()
      .optional(),
    titleAr: z
      .string()
      .trim()
      .max(TRAINING_SESSION_TITLE_MAX_LENGTH)
      .nullable()
      .optional(),
    startsAt: localDateTime,
    endsAt: localDateTime,
    location: z
      .string()
      .trim()
      .max(TRAINING_SESSION_LOCATION_MAX_LENGTH)
      .nullable()
      .optional(),
    capacity: z.coerce
      .number()
      .int()
      .min(TRAINING_SESSION_CAPACITY_MIN)
      .max(TRAINING_SESSION_CAPACITY_MAX),
    trainerEmployeeId,
    trainerName: z
      .string()
      .trim()
      .max(TRAINING_SESSION_TRAINER_NAME_MAX_LENGTH)
      .nullable()
      .optional(),
  }
}

const endsAfterStarts = (v: { startsAt: string; endsAt: string }) =>
  new Date(v.endsAt) > new Date(v.startsAt)

export function createSessionFormSchema(validation: SessionFormValidation) {
  return z
    .object({
      courseId: z.string().uuid(validation.courseRequired),
      ...sessionFields(validation),
    })
    .refine(endsAfterStarts, { message: validation.endAfterStart })
}

export type SessionFormInput = z.input<
  ReturnType<typeof createSessionFormSchema>
>
export type SessionFormValues = z.output<
  ReturnType<typeof createSessionFormSchema>
>

export function createUpdateSessionFormSchema(
  validation: SessionFormValidation
) {
  return z
    .object({
      ...sessionFields(validation),
      status: z.enum(TRAINING_SESSION_STATUSES).optional(),
    })
    .refine(endsAfterStarts, { message: validation.endAfterStart })
}

export type UpdateSessionFormInput = z.input<
  ReturnType<typeof createUpdateSessionFormSchema>
>
export type UpdateSessionFormValues = z.output<
  ReturnType<typeof createUpdateSessionFormSchema>
>

export function getCreateSessionDefaults(
  initialCourseId?: string
): SessionFormInput {
  return {
    courseId: initialCourseId ?? "",
    titleEn: null,
    titleAr: null,
    startsAt: "",
    endsAt: "",
    location: null,
    capacity: 20,
    trainerEmployeeId: "",
    trainerName: null,
  }
}

/** ISO instant -> datetime-local value in the browser time zone. */
function toLocalDateTimeValue(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ""
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function getUpdateSessionDefaults(input: {
  titleEn: string | null
  titleAr: string | null
  startsAt: string
  endsAt: string
  location: string | null
  capacity: number
  trainerEmployeeId: string | null
  trainerName: string | null
}): UpdateSessionFormInput {
  return {
    titleEn: input.titleEn,
    titleAr: input.titleAr,
    startsAt: toLocalDateTimeValue(input.startsAt),
    endsAt: toLocalDateTimeValue(input.endsAt),
    location: input.location,
    capacity: input.capacity,
    trainerEmployeeId: input.trainerEmployeeId ?? "",
    trainerName: input.trainerName,
    status: undefined,
  }
}

const emptyToNull = (v: string | null | undefined): string | null =>
  v && v.trim() !== "" ? v : null

const toInstant = (local: string): string => new Date(local).toISOString()

export function toCreateSessionInput(
  values: SessionFormValues
): CreateTrainingSessionInput {
  return {
    courseId: values.courseId,
    titleEn: emptyToNull(values.titleEn),
    titleAr: emptyToNull(values.titleAr),
    startsAt: toInstant(values.startsAt),
    endsAt: toInstant(values.endsAt),
    location: emptyToNull(values.location),
    capacity: values.capacity,
    trainerEmployeeId: values.trainerEmployeeId
      ? values.trainerEmployeeId
      : null,
    trainerName: emptyToNull(values.trainerName),
  }
}

export function toUpdateSessionInput(
  values: UpdateSessionFormValues
): UpdateTrainingSessionInput {
  return {
    titleEn: emptyToNull(values.titleEn),
    titleAr: emptyToNull(values.titleAr),
    startsAt: toInstant(values.startsAt),
    endsAt: toInstant(values.endsAt),
    location: emptyToNull(values.location),
    capacity: values.capacity,
    trainerEmployeeId: values.trainerEmployeeId
      ? values.trainerEmployeeId
      : null,
    trainerName: emptyToNull(values.trainerName),
    status: values.status,
  }
}
