import { useTranslation } from "react-i18next"

import type { FinalSettlementFormCopy } from "./final-settlement-form-types.js"

export function useFinalSettlementFormCopy(): FinalSettlementFormCopy {
  const { t } = useTranslation("onboarding")
  return {
    title: t("finalSettlement.create.title"),
    description: t("finalSettlement.create.description"),
    employee: {
      label: t("fields.employee.label"),
      placeholder: t("fields.employee.placeholder"),
    },
    submit: t("finalSettlement.create.submitLabel"),
    submitting: t("finalSettlement.create.submittingLabel"),
  }
}
