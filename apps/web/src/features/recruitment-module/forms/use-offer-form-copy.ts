import { useTranslation } from "react-i18next"

import type { OfferFormCopy } from "./offer-form-types.js"

export function useOfferFormCopy(mode: "create" | "update"): OfferFormCopy {
  const { t } = useTranslation("recruitment")
  return {
    title: t(`offer.${mode}.title`),
    description: t(`offer.${mode}.description`),
    salaryAmount: {
      label: t("fields.salaryAmount.label"),
      placeholder: t("fields.salaryAmount.placeholder"),
    },
    salaryCurrency: {
      label: t("fields.salaryCurrency.label"),
      placeholder: t("fields.salaryCurrency.placeholder"),
    },
    startDate: {
      label: t("fields.startDate.label"),
      placeholder: t("fields.startDate.placeholder"),
    },
    termsNote: {
      label: t("fields.termsNote.label"),
      placeholder: t("fields.termsNote.placeholder"),
    },
    expiresAt: {
      label: t("fields.expiresAt.label"),
      placeholder: t("fields.expiresAt.placeholder"),
    },
    submit: t(`offer.${mode}.submitLabel`),
    submitting: t(`offer.${mode}.submittingLabel`),
  }
}
