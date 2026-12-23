import { z } from "@avuny/zod"
import {
  REVIEW_SECTION_TEXT_MAX_LENGTH,
  REVIEW_STATUSES,
  REVIEW_TEMPLATE_SECTION_KEY_MAX_LENGTH,
  REVIEW_TEMPLATE_SECTION_TITLE_MAX_LENGTH,
} from "@avuny/contracts/performance"

import type {
  CreateReviewInput,
  ReviewStatus,
  UpdateReviewInput,
} from "../types.js"

export const ReviewFormSchema = z.object({
  cycleId: z.string().uuid(),
  employeeId: z.string().uuid(),
})

export type ReviewFormInput = z.input<typeof ReviewFormSchema>
export type ReviewFormValues = z.output<typeof ReviewFormSchema>

/** A blank rating input means "no rating yet" — it sends null. */
const OptionalRatingSchema = z
  .union([z.literal(""), z.coerce.number().int()])
  .nullable()
  .optional()

const ReviewSectionFormSchema = z.object({
  key: z.string().trim().min(1).max(REVIEW_TEMPLATE_SECTION_KEY_MAX_LENGTH),
  title: z.string().trim().min(1).max(REVIEW_TEMPLATE_SECTION_TITLE_MAX_LENGTH),
  text: z
    .string()
    .trim()
    .max(REVIEW_SECTION_TEXT_MAX_LENGTH)
    .nullable()
    .optional(),
  rating: OptionalRatingSchema,
})

export const UpdateReviewFormSchema = z.object({
  selfSections: z.array(ReviewSectionFormSchema),
  managerSections: z.array(ReviewSectionFormSchema),
  finalRating: OptionalRatingSchema,
  status: z.enum(REVIEW_STATUSES).optional(),
})

export type UpdateReviewFormInput = z.input<typeof UpdateReviewFormSchema>
export type UpdateReviewFormValues = z.output<typeof UpdateReviewFormSchema>

export function getCreateReviewDefaults(): ReviewFormInput {
  return {
    cycleId: "",
    employeeId: "",
  }
}

export function getUpdateReviewDefaults(input: {
  selfSections: {
    key: string
    title: string
    text: string | null
    rating: number | null
  }[]
  managerSections: {
    key: string
    title: string
    text: string | null
    rating: number | null
  }[]
  finalRating: number | null
  status: ReviewStatus
}): UpdateReviewFormInput {
  const mapSections = (
    sections: {
      key: string
      title: string
      text: string | null
      rating: number | null
    }[]
  ) =>
    sections.map((section) => ({
      key: section.key,
      title: section.title,
      text: section.text,
      rating: section.rating,
    }))
  return {
    selfSections: mapSections(input.selfSections),
    managerSections: mapSections(input.managerSections),
    finalRating: input.finalRating,
    status: input.status,
  }
}

export function toCreateReviewInput(
  values: ReviewFormValues
): CreateReviewInput {
  return {
    cycleId: values.cycleId,
    employeeId: values.employeeId,
  }
}

export function toUpdateReviewInput(
  values: UpdateReviewFormValues,
  currentStatus: ReviewStatus
): UpdateReviewInput {
  const mapSections = (sections: UpdateReviewFormValues["selfSections"]) =>
    sections.map((section) => ({
      key: section.key,
      title: section.title,
      text: section.text ? section.text : null,
      rating: section.rating === "" ? null : (section.rating ?? null),
    }))
  return {
    selfSections: mapSections(values.selfSections),
    managerSections: mapSections(values.managerSections),
    finalRating:
      values.finalRating === "" ? null : (values.finalRating ?? null),
    status: values.status === currentStatus ? undefined : values.status,
  }
}
