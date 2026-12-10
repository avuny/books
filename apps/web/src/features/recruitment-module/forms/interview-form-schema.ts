import { z } from "@avuny/zod"

import type {
  CreateInterviewInput,
  UpdateInterviewInput,
} from "../types.js"

// The form holds interviewer ids as one uuid per line; the container
// splits them into the array the API takes.
export const InterviewFormSchema = z.object({
  scheduledAt: z.string().min(1),
  interviewerIdsText: z.string().min(1),
})

export type InterviewFormInput = z.input<typeof InterviewFormSchema>
export type InterviewFormValues = z.output<typeof InterviewFormSchema>

export function splitInterviewerIds(text: string): string[] {
  return text
    .split(/[\n,]+/)
    .map((part) => part.trim())
    .filter(Boolean)
}

export function getCreateInterviewDefaults(): InterviewFormInput {
  return { scheduledAt: "", interviewerIdsText: "" }
}

export function getUpdateInterviewDefaults(input: {
  scheduledAt: string
  interviewerIds: string[]
}): InterviewFormInput {
  return {
    scheduledAt: input.scheduledAt,
    interviewerIdsText: input.interviewerIds.join("\n"),
  }
}

export function toCreateInterviewInput(
  values: InterviewFormValues,
): CreateInterviewInput {
  return {
    scheduledAt: values.scheduledAt,
    interviewerIds: splitInterviewerIds(values.interviewerIdsText),
  }
}

export function toUpdateInterviewInput(
  values: InterviewFormValues,
): UpdateInterviewInput {
  return {
    scheduledAt: values.scheduledAt,
    interviewerIds: splitInterviewerIds(values.interviewerIdsText),
  }
}
