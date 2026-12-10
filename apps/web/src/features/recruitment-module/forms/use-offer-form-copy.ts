import { useTranslation } from "react-i18next"

import type { OfferFormCopy } from "./offer-form-types.js"

export function useOfferFormCopy(mode: "create" | "update"): OfferFormCopy {
  const { t } = useTranslation("recruitment")
  return {
    title: t(`offer.${mode}.title`),
    description: t(`offer.${mode}.description`),
    salaryAmount: {
      label: t("offer.form.salaryAmount.label"),
      placeholder: t("offer.form.salaryAmount.placeholder"),
    },
    salaryCurrency: {
      label: t("offer.form.salaryCurrency.label"),
      placeholder: t("offer.form.salaryCurrency.placeholder"),
    },
    startDate: {
      label: t("offer.form.startDate.label"),
      placeholder: t("offer.form.startDate.placeholder"),
    },
    termsNote: {
      label: t("offer.form.termsNote.label"),
      placeholder: t("offer.form.termsNote.placeholder"),
    },
    expiresAt: {
      label: t("offer.form.expiresAt.label"),
      placeholder: t("offer.form.expiresAt.placeholder"),
    },
    submit: t(`offer.${mode}.submit`),
    submitting: t("offer.form.submitting"),
  }
}
