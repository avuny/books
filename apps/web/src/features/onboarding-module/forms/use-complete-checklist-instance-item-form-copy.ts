import { useTranslation } from "react-i18next"

import type { CompleteChecklistInstanceItemFormCopy } from "./complete-checklist-instance-item-form-types.js"

export function useCompleteChecklistInstanceItemFormCopy(): CompleteChecklistInstanceItemFormCopy {
  const { t } = useTranslation("onboarding")
  return {
    title: t("checklistInstanceItem.complete.title"),
    description: t("checklistInstanceItem.complete.description"),
    note: {
      label: t("fields.note.label"),
      placeholder: t("fields.note.placeholder"),
    },
    submit: t("checklistInstanceItem.complete.submitLabel"),
    submitting: t("checklistInstanceItem.complete.submittingLabel"),
  }
}
