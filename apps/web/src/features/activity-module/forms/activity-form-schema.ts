import { z } from "@avuny/zod"
import {
  ACTIVITY_BODY_MAX_LENGTH,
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

const UUID_OR_BLANK = z
  .string()
  .refine((value) => value === "" || /^[0-9a-f-]{36}$/i.test(value), {
    message: "Invalid id",
  })
  .transform((value) => (value === "" ? undefined : value))

const DATETIME_LOCAL_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/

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

export const CreateActivityFormSchema = z
  .object({
    parentKind: z.enum(["lead", "opportunity"]),
    leadId: UUID_OR_BLANK,
    opportunityId: UUID_OR_BLANK,
    type: z.enum(ACTIVITY_TYPES),
    title: z
      .string()
      .trim()
      .min(ACTIVITY_TITLE_MIN_LENGTH)
      .max(ACTIVITY_TITLE_MAX_LENGTH),
    body: z
      .string()
      .trim()
      .max(ACTIVITY_BODY_MAX_LENGTH)
      .transform((value) => (value === "" ? null : value)),
    dueAt: z
      .string()
      .refine(
        (value) => value === "" || DATETIME_LOCAL_PATTERN.test(value),
        { message: "Invalid date" },
      )
      .transform((value) => (value === "" ? null : value)),
    assigneeId: UUID_OR_BLANK,
  })
  .superRefine((values, ctx) => {
    // Exactly one parent (ACT-R2); a TASK needs a due date (ACT-R7).
    const hasLead = values.leadId !== undefined
    const hasOpportunity = values.opportunityId !== undefined
    if (hasLead === hasOpportunity) {
      ctx.addIssue({
        code: "custom",
        path: ["leadId"],
        message: "Choose a lead or a deal",
      })
    }
    if (values.type === "TASK" && values.dueAt === null) {
      ctx.addIssue({
        code: "custom",
        path: ["dueAt"],
        message: "A follow-up task needs a due date",
      })
    }
  })

/** What the form holds: text inputs are always strings, "" means "not set". */
export type CreateActivityFormInput = z.input<typeof CreateActivityFormSchema>

export type CreateActivityFormValues = z.output<typeof CreateActivityFormSchema>

/** The validated form output as a create input (due date as ISO). */
export function toCreateActivityInput(
  values: CreateActivityFormValues,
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
  assigneeId?: string | null,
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

export const UpdateActivityFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(ACTIVITY_TITLE_MIN_LENGTH)
    .max(ACTIVITY_TITLE_MAX_LENGTH),
  body: z
    .string()
    .trim()
    .max(ACTIVITY_BODY_MAX_LENGTH)
    .transform((value) => (value === "" ? null : value)),
  dueAt: z
    .string()
    .refine(
      (value) => value === "" || DATETIME_LOCAL_PATTERN.test(value),
      { message: "Invalid date" },
    )
    .transform((value) => (value === "" ? null : value)),
  assigneeId: UUID_OR_BLANK,
})

export type UpdateActivityFormInput = z.input<typeof UpdateActivityFormSchema>

export type UpdateActivityFormValues = z.output<typeof UpdateActivityFormSchema>

/** The validated form output as an update input (due date as ISO). */
export function toUpdateActivityInput(
  values: UpdateActivityFormValues,
): UpdateActivityInput {
  return {
    title: values.title,
    body: values.body,
    dueAt: toIsoDueAt(values.dueAt),
    assigneeId: values.assigneeId,
  }
}

export function getUpdateActivityDefaults(
  activity: ActivityDto,
): UpdateActivityFormInput {
  return {
    title: activity.title,
    body: activity.body ?? "",
    dueAt: toDatetimeLocal(activity.dueAt),
    assigneeId: activity.assigneeId,
  }
}

/** Complete dialog: outcome note + optional follow-up TASK. */
export const CompleteActivityFormSchema = z
  .object({
    outcome: z
      .string()
      .trim()
      .max(ACTIVITY_OUTCOME_MAX_LENGTH)
      .transform((value) => (value === "" ? null : value)),
    createFollowUp: z.boolean(),
    followUpTitle: z
      .string()
      .trim()
      .max(ACTIVITY_TITLE_MAX_LENGTH)
      .transform((value) => (value === "" ? null : value)),
    followUpBody: z
      .string()
      .trim()
      .max(ACTIVITY_BODY_MAX_LENGTH)
      .transform((value) => (value === "" ? null : value)),
    followUpDueAt: z
      .string()
      .refine(
        (value) => value === "" || DATETIME_LOCAL_PATTERN.test(value),
        { message: "Invalid date" },
      )
      .transform((value) => (value === "" ? null : value)),
    followUpAssigneeId: UUID_OR_BLANK,
  })
  .superRefine((values, ctx) => {
    if (!values.createFollowUp) return
    if (values.followUpTitle === null) {
      ctx.addIssue({
        code: "custom",
        path: ["followUpTitle"],
        message: "A follow-up needs a title",
      })
    }
    if (values.followUpDueAt === null) {
      ctx.addIssue({
        code: "custom",
        path: ["followUpDueAt"],
        message: "A follow-up task needs a due date",
      })
    }
  })

export type CompleteActivityFormInput = z.input<
  typeof CompleteActivityFormSchema
>

export type CompleteActivityFormValues = z.output<
  typeof CompleteActivityFormSchema
>

/** The validated form output as a complete input (due date as ISO). */
export function toCompleteActivityInput(
  values: CompleteActivityFormValues,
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
export const CancelActivityFormSchema = z.object({
  reason: z
    .string()
    .trim()
    .max(ACTIVITY_OUTCOME_MAX_LENGTH)
    .transform((value) => (value === "" ? null : value)),
})

export type CancelActivityFormInput = z.input<typeof CancelActivityFormSchema>

export type CancelActivityFormValues = z.output<typeof CancelActivityFormSchema>

/** The validated form output as a cancel input. */
export function toCancelActivityInput(
  values: CancelActivityFormValues,
): CancelActivityInput {
  return { reason: values.reason }
}

export function getCancelActivityDefaults(): CancelActivityFormInput {
  return { reason: "" }
}
