import { z } from "@avuny/zod"
import {
  ACTIVITY_BODY_MAX_LENGTH,
  ACTIVITY_CANCEL_REASON_MAX_LENGTH,
  ACTIVITY_OUTCOME_MAX_LENGTH,
  ACTIVITY_TITLE_MAX_LENGTH,
  ACTIVITY_TITLE_MIN_LENGTH,
  ACTIVITY_TYPES,
} from "@avuny/contracts/activity"

import type {
  ActivityDto,
  ActivityParentKind,
  CancelActivityInput,
  CompleteActivityInput,
  CreateActivityInput,
  UpdateActivityInput,
} from "../types.js"

// Same bounds and rules as the contract schemas
// (`CreateActivitySchema` in `@avuny/contracts/activity` is the source of
// truth); this form schema only adds what a form needs: text inputs are
// always strings, a blank optional field means "not set", and `dueAt` is a
// `datetime-local` value ("YYYY-MM-DDTHH:mm") converted to ISO on submit.

/**
 * Already-translated validation messages for the activity forms, built by
 * the containers from the `activity` namespace (`copy.validation.*`) and
 * passed in here. The schemas take only strings: no `t()`, no locale
 * branch, and no code naming any locale.
 *
 * English values are byte-identical to what the forms showed before this
 * change (explicit literals, and zod's own defaults for the length
 * checks); only the Arabic values are new. Deliberately without explicit
 * messages: `invalid_type` and the parent-kind/type enum defaults. The
 * forms' defaults always supply every field with the right type, the two
 * enums are fixed-option selects with valid defaults, and
 * react-hook-form only writes strings for text inputs and a boolean for
 * the follow-up checkbox, so those issues cannot surface in the app.
 */
export type ActivityFormValidationStrings = {
  invalidId: string
  invalidDate: string
  chooseLeadOrDeal: string
  followUpTaskDueDate: string
  followUpTitleRequired: string
  titleTooShort: string
  titleTooLong: string
  bodyTooLong: string
  outcomeTooLong: string
  reasonTooLong: string
}

const DATETIME_LOCAL_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/

const uuidOrBlank = (validation: ActivityFormValidationStrings) =>
  z
    .string()
    .refine((value) => value === "" || /^[0-9a-f-]{36}$/i.test(value), {
      message: validation.invalidId,
    })
    .transform((value) => (value === "" ? undefined : value))

const datetimeLocalOrBlank = (validation: ActivityFormValidationStrings) =>
  z
    .string()
    .refine((value) => value === "" || DATETIME_LOCAL_PATTERN.test(value), {
      message: validation.invalidDate,
    })
    .transform((value) => (value === "" ? null : value))

/** `datetime-local` input value → ISO string (local time → UTC), or null. */
export function toIsoDueAt(value: string | null | undefined): string | null {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toISOString()
}

/** ISO string → `datetime-local` input value (local time), or "". */
export function toDatetimeLocal(iso: string | null | undefined): string {
  if (!iso) return ""
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function createActivityFormSchema(
  validation: ActivityFormValidationStrings
) {
  return z
    .object({
      parentKind: z.enum(["lead", "opportunity"]),
      leadId: uuidOrBlank(validation),
      opportunityId: uuidOrBlank(validation),
      type: z.enum(ACTIVITY_TYPES),
      title: z
        .string()
        .trim()
        .min(ACTIVITY_TITLE_MIN_LENGTH, { error: validation.titleTooShort })
        .max(ACTIVITY_TITLE_MAX_LENGTH, { error: validation.titleTooLong }),
      body: z
        .string()
        .trim()
        .max(ACTIVITY_BODY_MAX_LENGTH, {
          error: validation.bodyTooLong,
        })
        .transform((value) => (value === "" ? null : value)),
      dueAt: datetimeLocalOrBlank(validation),
      assigneeId: uuidOrBlank(validation),
    })
    .superRefine((values, ctx) => {
      // Exactly one parent (ACT-R2); a TASK needs a due date (ACT-R7).
      const hasLead = values.leadId !== undefined
      const hasOpportunity = values.opportunityId !== undefined
      if (hasLead === hasOpportunity) {
        ctx.addIssue({
          code: "custom",
          path: ["leadId"],
          message: validation.chooseLeadOrDeal,
        })
      }
      if (values.type === "TASK" && values.dueAt === null) {
        ctx.addIssue({
          code: "custom",
          path: ["dueAt"],
          message: validation.followUpTaskDueDate,
        })
      }
    })
}

/** What the form holds: text inputs are always strings, "" means "not set". */
export type CreateActivityFormInput = z.input<
  ReturnType<typeof createActivityFormSchema>
>

export type CreateActivityFormValues = z.output<
  ReturnType<typeof createActivityFormSchema>
>

/** The validated form output as a create input (due date as ISO). */
export function toCreateActivityInput(
  values: CreateActivityFormValues
): CreateActivityInput {
  return {
    leadId: values.leadId ?? null,
    opportunityId: values.opportunityId ?? null,
    type: values.type,
    title: values.title,
    body: values.body,
    dueAt: toIsoDueAt(values.dueAt),
    assigneeId: values.assigneeId ?? null,
  }
}

export function getCreateActivityDefaults(
  parent?: { kind: ActivityParentKind; id: string } | null,
  assigneeId?: string | null
): CreateActivityFormInput {
  return {
    parentKind: parent?.kind ?? "lead",
    leadId: parent?.kind === "lead" ? parent.id : "",
    opportunityId: parent?.kind === "opportunity" ? parent.id : "",
    type: "NOTE",
    title: "",
    body: "",
    dueAt: "",
    assigneeId: assigneeId ?? "",
  }
}

export function updateActivityFormSchema(
  validation: ActivityFormValidationStrings
) {
  return z.object({
    title: z
      .string()
      .trim()
      .min(ACTIVITY_TITLE_MIN_LENGTH, { error: validation.titleTooShort })
      .max(ACTIVITY_TITLE_MAX_LENGTH, { error: validation.titleTooLong }),
    body: z
      .string()
      .trim()
      .max(ACTIVITY_BODY_MAX_LENGTH, {
        error: validation.bodyTooLong,
      })
      .transform((value) => (value === "" ? null : value)),
    dueAt: datetimeLocalOrBlank(validation),
    assigneeId: uuidOrBlank(validation),
  })
}

export type UpdateActivityFormInput = z.input<
  ReturnType<typeof updateActivityFormSchema>
>

export type UpdateActivityFormValues = z.output<
  ReturnType<typeof updateActivityFormSchema>
>

/** The validated form output as an update input (due date as ISO). */
export function toUpdateActivityInput(
  values: UpdateActivityFormValues
): UpdateActivityInput {
  return {
    title: values.title,
    body: values.body,
    dueAt: toIsoDueAt(values.dueAt),
    assigneeId: values.assigneeId,
  }
}

export function getUpdateActivityDefaults(
  activity: ActivityDto
): UpdateActivityFormInput {
  return {
    title: activity.title,
    body: activity.body ?? "",
    dueAt: toDatetimeLocal(activity.dueAt),
    assigneeId: activity.assigneeId,
  }
}

/** Complete dialog: outcome note + optional follow-up TASK. */
export function completeActivityFormSchema(
  validation: ActivityFormValidationStrings
) {
  return z
    .object({
      outcome: z
        .string()
        .trim()
        .max(ACTIVITY_OUTCOME_MAX_LENGTH, {
          error: validation.outcomeTooLong,
        })
        .transform((value) => (value === "" ? null : value)),
      createFollowUp: z.boolean(),
      followUpTitle: z
        .string()
        .trim()
        .max(ACTIVITY_TITLE_MAX_LENGTH, {
          error: validation.titleTooLong,
        })
        .transform((value) => (value === "" ? null : value)),
      followUpBody: z
        .string()
        .trim()
        .max(ACTIVITY_BODY_MAX_LENGTH, {
          error: validation.bodyTooLong,
        })
        .transform((value) => (value === "" ? null : value)),
      followUpDueAt: datetimeLocalOrBlank(validation),
      followUpAssigneeId: uuidOrBlank(validation),
    })
    .superRefine((values, ctx) => {
      if (!values.createFollowUp) return
      if (values.followUpTitle === null) {
        ctx.addIssue({
          code: "custom",
          path: ["followUpTitle"],
          message: validation.followUpTitleRequired,
        })
      }
      if (values.followUpDueAt === null) {
        ctx.addIssue({
          code: "custom",
          path: ["followUpDueAt"],
          message: validation.followUpTaskDueDate,
        })
      }
    })
}

export type CompleteActivityFormInput = z.input<
  ReturnType<typeof completeActivityFormSchema>
>

export type CompleteActivityFormValues = z.output<
  ReturnType<typeof completeActivityFormSchema>
>

/** The validated form output as a complete input (due date as ISO). */
export function toCompleteActivityInput(
  values: CompleteActivityFormValues
): CompleteActivityInput {
  return {
    outcome: values.outcome,
    followUp: values.createFollowUp
      ? {
          title: values.followUpTitle ?? "",
          body: values.followUpBody,
          dueAt: toIsoDueAt(values.followUpDueAt) ?? "",
          assigneeId: values.followUpAssigneeId ?? null,
        }
      : null,
  }
}

export function getCompleteActivityDefaults(): CompleteActivityFormInput {
  return {
    outcome: "",
    createFollowUp: false,
    followUpTitle: "",
    followUpBody: "",
    followUpDueAt: "",
    followUpAssigneeId: "",
  }
}

/** Cancel dialog: optional reason, stored in `outcome`. */
export function cancelActivityFormSchema(
  validation: ActivityFormValidationStrings
) {
  return z.object({
    reason: z
      .string()
      .trim()
      .max(ACTIVITY_CANCEL_REASON_MAX_LENGTH, {
        error: validation.reasonTooLong,
      })
      .transform((value) => (value === "" ? null : value)),
  })
}

export type CancelActivityFormInput = z.input<
  ReturnType<typeof cancelActivityFormSchema>
>

export type CancelActivityFormValues = z.output<
  ReturnType<typeof cancelActivityFormSchema>
>

/** The validated form output as a cancel input. */
export function toCancelActivityInput(
  values: CancelActivityFormValues
): CancelActivityInput {
  return { reason: values.reason }
}

export function getCancelActivityDefaults(): CancelActivityFormInput {
  return { reason: "" }
}
