import { useTranslation } from "react-i18next"

import type { InterviewFormCopy } from "./interview-form-types.js"

export function useInterviewFormCopy(
  mode: "create" | "update"
): InterviewFormCopy {
  const { t } = useTranslation("recruitment")
  return {
    title: t(`interview.${mode}.title`),
    description: t(`interview.${mode}.description`),
    scheduledAt: {
      label: t("fields.scheduledAt.label"),
      placeholder: t("fields.scheduledAt.placeholder"),
    },
    interviewerIdsText: {
      label: t("fields.interviewers.label"),
      placeholder: t("fields.interviewers.placeholder"),
    },
    submit: t(`interview.${mode}.submitLabel`),
    submitting: t(`interview.${mode}.submittingLabel`),
  }
}
