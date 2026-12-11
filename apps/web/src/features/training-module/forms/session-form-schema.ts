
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

/** A datetime-local value ("YYYY-MM-DDTHH:mm"); converted to an instant in the mappers. */
const LocalDateTimeSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/, {
    message: "Date and time are required",
  })

/** An empty combobox value means "no trainer employee" (free-text name instead). */
const TrainerEmployeeIdSchema = z
  .union([z.string().uuid(), z.literal(""), z.null()])
  .optional()

const sessionFields = {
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
  startsAt: LocalDateTimeSchema,
  endsAt: LocalDateTimeSchema,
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
  trainerEmployeeId: TrainerEmployeeIdSchema,
  trainerName: z
    .string()
    .trim()
    .max(TRAINING_SESSION_TRAINER_NAME_MAX_LENGTH)
    .nullable()
    .optional(),
}

const endsAfterStarts = (v: { startsAt: string; endsAt: string }) =>
  new Date(v.endsAt) > new Date(v.startsAt)

export const SessionFormSchema = z
  .object({
    courseId: z.string().uuid(),
    ...sessionFields,
  })
  .refine(endsAfterStarts, {
    message: "Session end must be after its start",
  })

export type SessionFormInput = z.input<typeof SessionFormSchema>
export type SessionFormValues = z.output<typeof SessionFormSchema>

export const UpdateSessionFormSchema = z
  .object({
    ...sessionFields,
    status: z.enum(TRAINING_SESSION_STATUSES).optional(),
  })
  .refine(endsAfterStarts, {
    message: "Session end must be after its start",
  })

export type UpdateSessionFormInput = z.input<typeof UpdateSessionFormSchema>
export type UpdateSessionFormValues = z.output<typeof UpdateSessionFormSchema>

export function getCreateSessionDefaults(
  initialCourseId?: string,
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
  values: SessionFormValues,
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
  values: UpdateSessionFormValues,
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
