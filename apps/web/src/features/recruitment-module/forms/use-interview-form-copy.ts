import { useTranslation } from "react-i18next"

import type { InterviewFormCopy } from "./interview-form-types.js"

export function useInterviewFormCopy(mode: "create" | "update"): InterviewFormCopy {
  const { t } = useTranslation("recruitment")
  return {
    title: t(`interview.${mode}.title`),
    description: t(`interview.${mode}.description`),
    scheduledAt: {
      label: t("interview.form.scheduledAt.label"),
      placeholder: t("interview.form.scheduledAt.placeholder"),
    },
    interviewerIdsText: {
      label: t("interview.form.interviewerIds.label"),
      placeholder: t("interview.form.interviewerIds.placeholder"),
    },
    submit: t(`interview.${mode}.submit`),
    submitting: t("interview.form.submitting"),
  }
}
