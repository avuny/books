import { useTranslation } from "react-i18next"

import type { JobOpeningFormCopy } from "./job-opening-form-types.js"

export function useJobOpeningFormCopy(
  mode: "create" | "update"
): JobOpeningFormCopy {
  const { t } = useTranslation("recruitment")
  return {
    title: t(`jobOpening.${mode}.title`),
    description: t(`jobOpening.${mode}.description`),
    position: {
      label: t("fields.position.label"),
      placeholder: t("fields.position.placeholder"),
    },
    headcount: {
      label: t("fields.headcount.label"),
      placeholder: t("fields.headcount.placeholder"),
    },
    descriptionEn: {
      label: t("fields.descriptionEn.label"),
      placeholder: t("fields.descriptionEn.placeholder"),
    },
    descriptionAr: {
      label: t("fields.descriptionAr.label"),
      placeholder: t("fields.descriptionAr.placeholder"),
    },
    submit: t(`jobOpening.${mode}.submitLabel`),
    submitting: t(`jobOpening.${mode}.submittingLabel`),
  }
}
