import { useTranslation } from "react-i18next"

import type { AssetHandoverFormCopy } from "./asset-handover-form-types.js"

export function useAssetHandoverFormCopy(): AssetHandoverFormCopy {
  const { t } = useTranslation("onboarding")
  return {
    title: t("assetHandover.create.title"),
    description: t("assetHandover.create.description"),
    asset: {
      label: t("fields.assetId.label"),
      placeholder: t("fields.assetId.placeholder"),
    },
    note: {
      label: t("fields.note.label"),
      placeholder: t("fields.note.placeholder"),
    },
    submit: t("assetHandover.create.submitLabel"),
    submitting: t("assetHandover.create.submittingLabel"),
  }
}
