import { useTranslation } from "react-i18next"

import { APPLICANT_SOURCES } from "../types.js"
import type { ApplicantFormCopy } from "./applicant-form-types.js"

export function useApplicantFormCopy(mode: "create" | "update"): ApplicantFormCopy {
  const { t } = useTranslation("recruitment")
  return {
    title: t(`applicant.${mode}.title`),
    description: t(`applicant.${mode}.description`),
    fullName: {
      label: t("applicant.form.fullName.label"),
      placeholder: t("applicant.form.fullName.placeholder"),
    },
    email: {
      label: t("applicant.form.email.label"),
      placeholder: t("applicant.form.email.placeholder"),
    },
    phone: {
      label: t("applicant.form.phone.label"),
      placeholder: t("applicant.form.phone.placeholder"),
    },
    source: {
      label: t("applicant.form.source.label"),
      placeholder: t("applicant.form.source.placeholder"),
    },
    submit: t(`applicant.${mode}.submit`),
    submitting: t("applicant.form.submitting"),
  }
}

export function useApplicantSourceOptions(): {
  value: (typeof APPLICANT_SOURCES)[number]
  label: string
}[] {
  const { t } = useTranslation("recruitment")
  return APPLICANT_SOURCES.map((source) => ({
    value: source,
    label: t(`applicant.source.${source}`),
  }))
}
