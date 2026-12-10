import { useTranslation } from "react-i18next"

import type { JobOpeningFormCopy } from "./job-opening-form-types.js"

export function useJobOpeningFormCopy(mode: "create" | "update"): JobOpeningFormCopy {
  const { t } = useTranslation("recruitment")
  return {
    title: t(`opening.${mode}.title`),
    description: t(`opening.${mode}.description`),
    position: {
      label: t("opening.form.position.label"),
      placeholder: t("opening.form.position.placeholder"),
      searchPlaceholder: t("opening.form.position.searchPlaceholder"),
      noResults: t("opening.form.position.noResults"),
      loading: t("opening.form.position.loading"),
    },
    headcount: {
      label: t("opening.form.headcount.label"),
      placeholder: t("opening.form.headcount.placeholder"),
    },
    descriptionEn: {
      label: t("opening.form.descriptionEn.label"),
      placeholder: t("opening.form.descriptionEn.placeholder"),
    },
    descriptionAr: {
      label: t("opening.form.descriptionAr.label"),
      placeholder: t("opening.form.descriptionAr.placeholder"),
    },
    submit: t(`opening.${mode}.submit`),
    submitting: t("opening.form.submitting"),
  }
}
