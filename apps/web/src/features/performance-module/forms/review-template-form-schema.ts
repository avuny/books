import { z } from "@avuny/zod"
import {
  REVIEW_SECTION_TEXT_MAX_LENGTH,
  REVIEW_TEMPLATE_NAME_MAX_LENGTH,
  REVIEW_TEMPLATE_NAME_MIN_LENGTH,
  REVIEW_TEMPLATE_SECTION_KEY_MAX_LENGTH,
  REVIEW_TEMPLATE_SECTION_TITLE_MAX_LENGTH,
} from "@avuny/contracts/performance"

import type {
  CreateReviewTemplateInput,
  ReviewRatingScale,
  ReviewTemplateSection,
  UpdateReviewTemplateInput,
} from "../types.js"

const reviewTemplateSectionFormSchema = (
  validation: ReviewTemplateFormValidation
) =>
  z.object({
    key: z
      .string()
      .trim()
      .min(1, validation.sectionKeyRequired)
      .max(REVIEW_TEMPLATE_SECTION_KEY_MAX_LENGTH),
    title: z
      .string()
      .trim()
      .min(1, validation.sectionTitleRequired)
      .max(REVIEW_TEMPLATE_SECTION_TITLE_MAX_LENGTH),
    description: z
      .string()
      .trim()
      .max(REVIEW_SECTION_TEXT_MAX_LENGTH)
      .nullable()
      .optional(),
    sortOrder: z.coerce.number().int().min(0),
  })

const reviewRatingLabelFormSchema = (
  validation: ReviewTemplateFormValidation
) =>
  z.object({
    value: z.coerce.number().int(),
    label: z
      .string()
      .trim()
      .min(1, validation.ratingLabelRequired)
      .max(REVIEW_TEMPLATE_SECTION_TITLE_MAX_LENGTH),
  })

/**
 * Already-translated validation messages for the review-template form, built
 * by the container from the `performance` namespace (`validation.*`) and passed
 * into the schema factory (#1176). English values are byte-identical to the
 * literal the form showed before the change.
 */
export type ReviewTemplateFormValidation = {
  nameRequired: string
  ratingLabelRequired: string
  ratingScaleMaxAboveMin: string
  sectionKeyRequired: string
  sectionTitleRequired: string
}

const reviewRatingScaleFormSchema = (
  validation: ReviewTemplateFormValidation
) =>
  z
    .object({
      min: z.coerce.number().int(),
      max: z.coerce.number().int(),
      labels: z.array(reviewRatingLabelFormSchema(validation)).min(1),
    })
    .refine((v) => v.max > v.min, {
      message: validation.ratingScaleMaxAboveMin,
    })

// One schema for create and update (the onboarding template-form
// precedent): a template is edited as a whole — name, sections and
// rating scale are always submitted together.
export function createReviewTemplateFormSchema(
  validation: ReviewTemplateFormValidation
) {
  return z.object({
    name: z
      .string()
      .trim()
      .min(REVIEW_TEMPLATE_NAME_MIN_LENGTH, validation.nameRequired)
      .max(REVIEW_TEMPLATE_NAME_MAX_LENGTH),
    sections: z.array(reviewTemplateSectionFormSchema(validation)).min(1),
    ratingScale: reviewRatingScaleFormSchema(validation),
    isActive: z.boolean().optional(),
  })
}

export type ReviewTemplateFormInput = z.input<
  ReturnType<typeof createReviewTemplateFormSchema>
>
export type ReviewTemplateFormValues = z.output<
  ReturnType<typeof createReviewTemplateFormSchema>
>

export function getCreateReviewTemplateDefaults(): ReviewTemplateFormInput {
  return {
    name: "",
    sections: [{ key: "", title: "", description: null, sortOrder: 0 }],
    ratingScale: {
      min: 1,
      max: 5,
      labels: [
        { value: 1, label: "" },
        { value: 2, label: "" },
        { value: 3, label: "" },
        { value: 4, label: "" },
        { value: 5, label: "" },
      ],
    },
    isActive: true,
  }
}

export function getUpdateReviewTemplateDefaults(input: {
  name: string
  sections: ReviewTemplateSection[]
  ratingScale: ReviewRatingScale
  isActive: boolean
}): ReviewTemplateFormInput {
  return {
    name: input.name,
    sections: input.sections.map((section) => ({
      key: section.key,
      title: section.title,
      description: section.description ?? null,
      sortOrder: section.sortOrder,
    })),
    ratingScale: {
      min: input.ratingScale.min,
      max: input.ratingScale.max,
      labels: input.ratingScale.labels.map((label) => ({
        value: label.value,
        label: label.label,
      })),
    },
    isActive: input.isActive,
  }
}

export function toCreateReviewTemplateInput(
  values: ReviewTemplateFormValues
): CreateReviewTemplateInput {
  return {
    name: values.name,
    sections: values.sections.map((section) => ({
      key: section.key,
      title: section.title,
      description: section.description ?? null,
      sortOrder: section.sortOrder,
    })),
    ratingScale: {
      min: values.ratingScale.min,
      max: values.ratingScale.max,
      labels: values.ratingScale.labels.map((label) => ({
        value: label.value,
        label: label.label,
      })),
    },
    isActive: values.isActive,
  }
}

export function toUpdateReviewTemplateInput(
  values: ReviewTemplateFormValues
): UpdateReviewTemplateInput {
  return {
    name: values.name,
    sections: values.sections.map((section) => ({
      key: section.key,
      title: section.title,
      description: section.description ?? null,
      sortOrder: section.sortOrder,
    })),
    ratingScale: {
      min: values.ratingScale.min,
      max: values.ratingScale.max,
      labels: values.ratingScale.labels.map((label) => ({
        value: label.value,
        label: label.label,
      })),
    },
    isActive: values.isActive,
  }
}
