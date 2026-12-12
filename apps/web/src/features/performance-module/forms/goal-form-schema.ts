import { z } from "@avuny/zod"
import {
  GOAL_PROGRESS_MAX,
  GOAL_PROGRESS_MIN,
  GOAL_STATUSES,
  GOAL_TARGET_MAX_LENGTH,
  GOAL_TITLE_MAX_LENGTH,
  GOAL_TITLE_MIN_LENGTH,
  GOAL_WEIGHT_BPS_MAX,
  GOAL_WEIGHT_BPS_MIN,
} from "@avuny/contracts/performance"

import type {
  CreateGoalInput,
  GoalStatus,
  UpdateGoalInput,
} from "../types.js"

const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { message: "Date must be YYYY-MM-DD" })

/** An empty combobox value means "no cycle" (a personal draft, D-PERF-5). */
const CycleIdSchema = z
  .union([z.string().uuid(), z.literal(""), z.null()])
  .optional()

export const GoalFormSchema = z.object({
  cycleId: CycleIdSchema,
  employeeId: z.string().uuid(),
  title: z
    .string()
    .trim()
    .min(GOAL_TITLE_MIN_LENGTH)
    .max(GOAL_TITLE_MAX_LENGTH),
  target: z
    .string()
    .trim()
    .max(GOAL_TARGET_MAX_LENGTH)
    .nullable()
    .optional(),
  weightBps: z.coerce
    .number()
    .int()
    .min(GOAL_WEIGHT_BPS_MIN)
    .max(GOAL_WEIGHT_BPS_MAX),
  dueDate: IsoDateSchema.nullable().optional(),
  progress: z.coerce
    .number()
    .int()
    .min(GOAL_PROGRESS_MIN)
    .max(GOAL_PROGRESS_MAX),
})

export type GoalFormInput = z.input<typeof GoalFormSchema>
export type GoalFormValues = z.output<typeof GoalFormSchema>

export const UpdateGoalFormSchema = z.object({
  cycleId: CycleIdSchema,
  title: z
    .string()
    .trim()
    .min(GOAL_TITLE_MIN_LENGTH)
    .max(GOAL_TITLE_MAX_LENGTH)
    .optional(),
  target: z
    .string()
    .trim()
    .max(GOAL_TARGET_MAX_LENGTH)
    .nullable()
    .optional(),
  weightBps: z.coerce
    .number()
    .int()
    .min(GOAL_WEIGHT_BPS_MIN)
    .max(GOAL_WEIGHT_BPS_MAX)
    .optional(),
  dueDate: IsoDateSchema.nullable().optional(),
  progress: z.coerce
    .number()
    .int()
    .min(GOAL_PROGRESS_MIN)
    .max(GOAL_PROGRESS_MAX)
    .optional(),
  status: z.enum(GOAL_STATUSES).optional(),
})

export type UpdateGoalFormInput = z.input<typeof UpdateGoalFormSchema>
export type UpdateGoalFormValues = z.output<typeof UpdateGoalFormSchema>

export function getCreateGoalDefaults(): GoalFormInput {
  return {
    cycleId: "",
    employeeId: "",
    title: "",
    target: null,
    weightBps: 0,
    dueDate: null,
    progress: 0,
  }
}

export function getUpdateGoalDefaults(input: {
  cycleId: string | null
  title: string
  target: string | null
  weightBps: number
  dueDate: string | null
  progress: number
  status: GoalStatus
}): UpdateGoalFormInput {
  return {
    cycleId: input.cycleId ?? "",
    title: input.title,
    target: input.target,
    weightBps: input.weightBps,
    dueDate: input.dueDate,
    progress: input.progress,
    status: input.status,
  }
}

export function toCreateGoalInput(values: GoalFormValues): CreateGoalInput {
  return {
    employeeId: values.employeeId,
    cycleId: values.cycleId ? values.cycleId : null,
    title: values.title,
    target: values.target ?? null,
    weightBps: values.weightBps,
    dueDate: values.dueDate ?? null,
    progress: values.progress,
  }
}

export function toUpdateGoalInput(
  values: UpdateGoalFormValues,
  currentStatus: GoalStatus,
): UpdateGoalInput {
  return {
    cycleId: values.cycleId === "" ? null : values.cycleId,
    title: values.title,
    target: values.target ?? null,
    weightBps: values.weightBps,
    dueDate: values.dueDate ?? null,
    progress: values.progress,
    // #1352: the select opens on the current status; an untouched
    // (or re-selected) status sends nothing, as before.
    status: values.status === currentStatus ? undefined : values.status,
  }
}
