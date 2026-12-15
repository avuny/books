import { useTranslation } from "react-i18next"

import type { CompleteAssetHandoverFormCopy } from "./complete-asset-handover-form-types.js"

export function useCompleteAssetHandoverFormCopy(): CompleteAssetHandoverFormCopy {
  const { t } = useTranslation("onboarding")
  return {
    title: t("assetHandover.complete.title"),
    description: t("assetHandover.complete.description"),
    note: {
      label: t("fields.note.label"),
      placeholder: t("fields.note.placeholder"),
    },
    submit: t("assetHandover.complete.submitLabel"),
    submitting: t("assetHandover.complete.submittingLabel"),
  }
}
