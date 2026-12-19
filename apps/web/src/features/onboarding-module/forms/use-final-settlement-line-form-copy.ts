import { useTranslation } from "react-i18next"

import { useOnboardingLabels } from "../lib/use-onboarding-labels.js"
import {
  FINAL_SETTLEMENT_LINE_KINDS,
  FINAL_SETTLEMENT_LINE_SOURCE_TYPES,
} from "../types.js"
import type {
  FinalSettlementLineFormCopy,
  UpdateFinalSettlementLineFormCopy,
} from "./final-settlement-line-form-types.js"

export function useFinalSettlementLineFormCopy(
  mode: "create"
): FinalSettlementLineFormCopy
export function useFinalSettlementLineFormCopy(
  mode: "update"
): UpdateFinalSettlementLineFormCopy
export function useFinalSettlementLineFormCopy(
  mode: "create" | "update"
): FinalSettlementLineFormCopy | UpdateFinalSettlementLineFormCopy {
  const { t } = useTranslation("onboarding")
  const {
    getFinalSettlementLineKindLabel,
    getFinalSettlementLineSourceTypeLabel,
  } = useOnboardingLabels()
  const shared = {
    validation: {
      amountIntegerMinorUnits: t("validation.amountIntegerMinorUnits"),
      labelRequired: t("validation.labelRequired"),
    },
    label: {
      label: t("fields.label.label"),
      placeholder: t("fields.label.placeholder"),
    },
    amountMinor: {
      label: t("fields.amountMinor.label"),
      placeholder: t("fields.amountMinor.placeholder"),
    },
    balanceHalfUnits: {
      label: t("fields.balanceHalfUnits.label"),
      placeholder: t("fields.balanceHalfUnits.placeholder"),
    },
    isPayable: { label: t("fields.isPayable.label") },
    note: {
      label: t("fields.note.label"),
      placeholder: t("fields.note.placeholder"),
    },
  }
  if (mode === "update") {
    return {
      title: t("finalSettlementLine.update.title"),
      description: t("finalSettlementLine.update.description"),
      ...shared,
      submit: t("finalSettlementLine.update.submitLabel"),
      submitting: t("finalSettlementLine.update.submittingLabel"),
    }
  }
  return {
    title: t("finalSettlementLine.create.title"),
    description: t("finalSettlementLine.create.description"),
    kind: {
      label: t("fields.kind.label"),
      placeholder: t("fields.kind.placeholder"),
    },
    kindOptions: FINAL_SETTLEMENT_LINE_KINDS.map((kind) => ({
      value: kind,
      label: getFinalSettlementLineKindLabel(kind),
    })),
    sourceType: {
      label: t("fields.sourceType.label"),
      placeholder: t("fields.sourceType.placeholder"),
    },
    sourceTypeOptions: FINAL_SETTLEMENT_LINE_SOURCE_TYPES.map((sourceType) => ({
      value: sourceType,
      label: getFinalSettlementLineSourceTypeLabel(sourceType),
    })),
    sourceId: {
      label: t("fields.sourceId.label"),
      placeholder: t("fields.sourceId.placeholder"),
    },
    sortOrder: {
      label: t("fields.sortOrder.label"),
      placeholder: t("fields.sortOrder.placeholder"),
    },
    ...shared,
    submit: t("finalSettlementLine.create.submitLabel"),
    submitting: t("finalSettlementLine.create.submittingLabel"),
  }
}
