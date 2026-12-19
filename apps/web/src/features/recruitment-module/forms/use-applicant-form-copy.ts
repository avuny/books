import { useTranslation } from "react-i18next"

import { APPLICANT_SOURCES } from "../types.js"
import type { ApplicantFormCopy } from "./applicant-form-types.js"

export function useApplicantFormCopy(
  mode: "create" | "update"
): ApplicantFormCopy {
  const { t } = useTranslation("recruitment")
  return {
    validation: {
      emailInvalid: t("validation.emailInvalid"),
      fullNameRequired: t("validation.fullNameRequired"),
    },
    title: t(`applicant.${mode}.title`),
    description: t(`applicant.${mode}.description`),
    fullName: {
      label: t("fields.fullName.label"),
      placeholder: t("fields.fullName.placeholder"),
    },
    email: {
      label: t("fields.email.label"),
      placeholder: t("fields.email.placeholder"),
    },
    phone: {
      label: t("fields.phone.label"),
      placeholder: t("fields.phone.placeholder"),
    },
    source: {
      label: t("fields.source.label"),
      placeholder: t("fields.source.placeholder"),
    },
    submit: t(`applicant.${mode}.submitLabel`),
    submitting: t(`applicant.${mode}.submittingLabel`),
  }
}

export function useApplicantSourceOptions(): {
  value: (typeof APPLICANT_SOURCES)[number]
  label: string
}[] {
  const { t } = useTranslation("recruitment")
  return APPLICANT_SOURCES.map((source) => ({
    value: source,
    label: t(`labels.applicantSources.${source}`),
  }))
}
