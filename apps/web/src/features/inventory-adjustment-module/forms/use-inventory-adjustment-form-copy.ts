import { useTranslation } from "react-i18next"
import type { InventoryAdjustmentFormCopy } from "./inventory-adjustment-form-types"

export function useInventoryAdjustmentFormCopy(
  mode: "create" | "update"
): InventoryAdjustmentFormCopy {
  const { t } = useTranslation("inventory-adjustment")

  return {
    title: t(`${mode}.title`),
    description: t(`${mode}.description`),
    referenceNumber: {
      label: t("fields.referenceNumber"),
      placeholder: t("fields.referenceNumberPlaceholder"),
    },
    date: {
      label: t("fields.date"),
      placeholder: t("fields.datePlaceholder"),
    },
    warehouse: {
      label: t("fields.warehouse"),
      placeholder: t("fields.warehousePlaceholder"),
    },
    direction: {
      label: t("fields.direction"),
      decrease: t("labels.direction.DECREASE"),
      increase: t("labels.direction.INCREASE"),
      both: t("labels.direction.BOTH"),
    },
    reason: {
      label: t("fields.reason"),
      placeholder: t("fields.reasonPlaceholder"),
    },
    formDescription: {
      label: t("fields.description"),
      placeholder: t("fields.descriptionPlaceholder"),
    },
    linesTitle: t("details.linesSummary"),
    addLine: t("actions.addLine"),
    removeLine: t("actions.removeLine"),
    noLines: t("empty.description"),
    fields: {
      item: {
        label: t("fields.item"),
        placeholder: t("fields.itemPlaceholder"),
      },
      location: {
        label: t("fields.location"),
        placeholder: t("fields.locationPlaceholder"),
      },
      unit: {
        label: t("fields.unit"),
        placeholder: t("fields.unitPlaceholder"),
      },
      batch: {
        label: t("fields.batch"),
        placeholder: t("fields.batchPlaceholder"),
      },
      newBatch: t("actions.addBatch", { defaultValue: "+ New Batch" }),
      countedQuantity: {
        label: t("fields.countedQuantity"),
        placeholder: "0.0000",
      },
      unitCost: {
        label: t("fields.unitCost", { defaultValue: "Unit cost per base unit (minor units)" }),
        placeholder: t("fields.unitCostPlaceholder", { defaultValue: "Suggested from the last receipt" }),
      },
      zeroCostReason: {
        label: t("fields.zeroCostReason", { defaultValue: "Why is it free?" }),
        placeholder: t("fields.zeroCostReasonPlaceholder", { defaultValue: "Select reason..." }),
      },
      zeroCostReasons: [
        { value: "SAMPLE", label: t("zeroCost.sample", { defaultValue: "Sample" }) },
        { value: "PROMOTION", label: t("zeroCost.promotion", { defaultValue: "Promotion" }) },
        { value: "FREE_ISSUE", label: t("zeroCost.freeIssue", { defaultValue: "Free issue" }) },
        { value: "OTHER", label: t("zeroCost.other", { defaultValue: "Other" }) },
      ],
      systemQuantity: t("fields.systemQuantity"),
      systemQuantityLocationTotal: t("fields.systemQuantityLocationTotal"),
      batchRequired: t("fields.batchRequired"),
      difference: t("fields.difference"),
      notes: {
        label: t("fields.notes"),
        placeholder: t("fields.notesPlaceholder"),
      },
    },
    submitDraftLabel: t("create.saveDraft"),
    submittingDraftLabel: t("create.saveDraft"),
    submitConfirmLabel: t("create.confirm"),
    submittingConfirmLabel: t("create.confirm"),
    confirmDialogTitle: t("actions.confirmTitle"),
    confirmDialogDescription: t("actions.confirmDescription"),
    cancelLabel: t("actions.cancelDialog"),
  }
}
