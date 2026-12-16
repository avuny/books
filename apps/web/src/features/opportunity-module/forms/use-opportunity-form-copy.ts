import { useTranslation } from "react-i18next"

import type { OpportunityFormCopy } from "./opportunity-form-types.js"
import { opportunityValidationCopy } from "./opportunity-form-validation.js"

export function useOpportunityFormCopy(
  mode: "create" | "update"
): OpportunityFormCopy {
  const { t } = useTranslation("opportunity")

  return {
    title: t(`${mode}.title`),
    description: t(`${mode}.description`),
    lead: {
      label: t("fields.lead.label"),
      placeholder: t("fields.lead.placeholder"),
      required: true,
    },
    owner: {
      label: t("fields.owner.label"),
      placeholder: t("fields.owner.placeholder"),
      required: true,
    },
    dealTitle: {
      label: t("fields.title.label"),
      placeholder: t("fields.title.placeholder"),
      required: true,
    },
    amount: {
      label: t("fields.amount.label"),
      placeholder: t("fields.amount.placeholder"),
      required: true,
    },
    currency: {
      label: t("fields.currency.label"),
      placeholder: t("fields.currency.placeholder"),
      required: true,
    },
    expectedCloseDate: {
      label: t("fields.expectedCloseDate.label"),
    },
    submitLabel: t(`${mode}.submitLabel`),
    submittingLabel: t(`${mode}.submittingLabel`),
    validation: opportunityValidationCopy(t),
  }
}
