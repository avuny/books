import type { GoalStatus } from "../types.js"

/** Localized strings shared by the create and update goal forms. */
export type GoalFormCopy = {
  title: string
  description: string
  cycle: { label: string; placeholder: string }
  employee: { label: string; placeholder: string }
  titleField: { label: string; placeholder: string }
  target: { label: string; placeholder: string }
  weightBps: { label: string; placeholder: string }
  dueDate: { label: string; placeholder: string }
  progress: { label: string; placeholder: string }
  submit: string
  submitting: string
}

/** Localized strings for the update goal form (adds the status move). */
export type UpdateGoalFormCopy = GoalFormCopy & {
  status: { label: string; placeholder: string }
  statusOptions: { value: GoalStatus; label: string }[]
}
