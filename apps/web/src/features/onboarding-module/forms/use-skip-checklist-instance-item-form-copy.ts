import { useTranslation } from "react-i18next"

import type { SkipChecklistInstanceItemFormCopy } from "./skip-checklist-instance-item-form-types.js"

export function useSkipChecklistInstanceItemFormCopy(): SkipChecklistInstanceItemFormCopy {
  const { t } = useTranslation("onboarding")
  return {
    title: t("checklistInstanceItem.skip.title"),
    description: t("checklistInstanceItem.skip.description"),
    note: {
      label: t("fields.note.label"),
      placeholder: t("fields.note.placeholder"),
    },
    submit: t("checklistInstanceItem.skip.submitLabel"),
    submitting: t("checklistInstanceItem.skip.submittingLabel"),
  }
}
