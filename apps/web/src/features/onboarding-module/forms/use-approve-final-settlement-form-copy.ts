import { useTranslation } from "react-i18next"

import type { ApproveFinalSettlementFormCopy } from "./approve-final-settlement-form-types.js"

export function useApproveFinalSettlementFormCopy(): ApproveFinalSettlementFormCopy {
  const { t } = useTranslation("onboarding")
  return {
    title: t("finalSettlement.approve.title"),
    description: t("finalSettlement.approve.description"),
    approvalNote: {
      label: t("fields.approvalNote.label"),
      placeholder: t("fields.approvalNote.placeholder"),
    },
    submit: t("finalSettlement.approve.submitLabel"),
    submitting: t("finalSettlement.approve.submittingLabel"),
  }
}
