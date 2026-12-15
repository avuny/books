import { z } from "@avuny/zod"
import { FEEDBACK_RESPONSE_TEXT_MAX_LENGTH } from "@avuny/contracts/performance"

import type {
  CreateFeedbackRequestInput,
  FeedbackRequestDto,
  UpdateFeedbackRequestInput,
} from "../types.js"

export const FeedbackRequestFormSchema = z.object({
  respondentId: z.string().uuid(),
  isAnonymous: z.boolean().optional(),
})

export type FeedbackRequestFormInput = z.input<typeof FeedbackRequestFormSchema>
export type FeedbackRequestFormValues = z.output<
  typeof FeedbackRequestFormSchema
>

/** A blank rating input means "no rating" — it sends null. */
const OptionalRatingSchema = z
  .union([z.literal(""), z.coerce.number().int()])
  .nullable()
  .optional()

export const RespondFeedbackRequestFormSchema = z.object({
  response: z.object({
    rating: OptionalRatingSchema,
    text: z
      .string()
      .trim()
      .max(FEEDBACK_RESPONSE_TEXT_MAX_LENGTH)
      .nullable()
      .optional(),
  }),
  isAnonymous: z.boolean().optional(),
})

export type RespondFeedbackRequestFormInput = z.input<
  typeof RespondFeedbackRequestFormSchema
>
export type RespondFeedbackRequestFormValues = z.output<
  typeof RespondFeedbackRequestFormSchema
>

export function getCreateFeedbackRequestDefaults(): FeedbackRequestFormInput {
  return {
    respondentId: "",
    // D-PERF-20: feedback is anonymous by default.
    isAnonymous: true,
  }
}

export function getRespondFeedbackRequestDefaults(
  request: FeedbackRequestDto,
): RespondFeedbackRequestFormInput {
  return {
    response: {
      rating: request.response?.rating ?? null,
      text: request.response?.text ?? null,
    },
    isAnonymous: request.isAnonymous,
  }
}

export function toCreateFeedbackRequestInput(
  values: FeedbackRequestFormValues,
): CreateFeedbackRequestInput {
  return {
    respondentId: values.respondentId,
    isAnonymous: values.isAnonymous,
  }
}

export function toRespondFeedbackRequestInput(
  values: RespondFeedbackRequestFormValues,
): UpdateFeedbackRequestInput {
  return {
    // Responding IS the transition (D-PERF-17): the PATCH always
    // carries status SUBMITTED — there is no status select on the form.
    status: "SUBMITTED",
    response: {
      rating:
        values.response.rating === ""
          ? null
          : (values.response.rating ?? null),
      text: values.response.text ? values.response.text : null,
    },
    isAnonymous: values.isAnonymous,
  }
}
