import { useTranslation } from "react-i18next"

import type {
  FeedbackRequestFormCopy,
  RespondFeedbackRequestFormCopy,
} from "./feedback-request-form-types.js"

export function useFeedbackRequestFormCopy(
  mode: "create",
): FeedbackRequestFormCopy
export function useFeedbackRequestFormCopy(
  mode: "respond",
): RespondFeedbackRequestFormCopy
export function useFeedbackRequestFormCopy(
  mode: "create" | "respond",
): FeedbackRequestFormCopy | RespondFeedbackRequestFormCopy {
  const { t } = useTranslation("performance")
  if (mode === "respond") {
    return {
      title: t("feedbackRequest.respond.title"),
      description: t("feedbackRequest.respond.description"),
      responseRating: { label: t("fields.ratingValue.label") },
      responseText: {
        label: t("fields.response.label"),
        placeholder: t("fields.response.placeholder"),
      },
      isAnonymous: { label: t("fields.isAnonymous.label") },
      submit: t("feedbackRequest.respond.submitLabel"),
      submitting: t("feedbackRequest.respond.submittingLabel"),
    }
  }
  return {
    title: t("feedbackRequest.create.title"),
    description: t("feedbackRequest.create.description"),
    respondent: {
      label: t("fields.respondentId.label"),
      placeholder: t("fields.respondentId.placeholder"),
    },
    isAnonymous: { label: t("fields.isAnonymous.label") },
    submit: t("feedbackRequest.create.submitLabel"),
    submitting: t("feedbackRequest.create.submittingLabel"),
  }
}
