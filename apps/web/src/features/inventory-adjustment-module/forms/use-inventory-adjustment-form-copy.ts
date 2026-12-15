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
        label: t("fields.unitCost", {
          defaultValue: "Unit cost per base unit",
        }),
        placeholder: t("fields.unitCostPlaceholder", {
          defaultValue: "Suggested from the last receipt",
        }),
      },
      zeroCostReason: {
        label: t("fields.zeroCostReason", { defaultValue: "Why is it free?" }),
        placeholder: t("fields.zeroCostReasonPlaceholder", {
          defaultValue: "Select reason...",
        }),
      },
      zeroCostReasons: [
        {
          value: "SAMPLE",
          label: t("zeroCost.sample", { defaultValue: "Sample" }),
        },
        {
          value: "PROMOTION",
          label: t("zeroCost.promotion", { defaultValue: "Promotion" }),
        },
        {
          value: "FREE_ISSUE",
          label: t("zeroCost.freeIssue", { defaultValue: "Free issue" }),
        },
        {
          value: "OTHER",
          label: t("zeroCost.other", { defaultValue: "Other" }),
        },
      ],
      systemQuantity: t("fields.systemQuantity"),
      systemQuantityLocationTotal: t("fields.systemQuantityLocationTotal"),
      batchRequired: t("fields.batchRequired"),
      batchEmpty: t("fields.batchEmpty", {
        defaultValue: "No batches available for this item",
      }),
      directionMismatch: t("fields.directionMismatch", {
        defaultValue:
          "Counted quantity does not match the adjustment type — a surplus must count above system stock and a shortage below it",
      }),
      difference: t("fields.difference"),
      notes: {
        label: t("fields.notes"),
        placeholder: t("fields.notesPlaceholder"),
      },
    },
    calculator: {
      title: t("calculator.title"),
      expressionLabel: t("calculator.expressionLabel"),
      resultLabel: t("calculator.resultLabel"),
      apply: t("calculator.apply"),
      cancel: t("calculator.cancel"),
      clear: t("calculator.clear"),
      backspace: t("calculator.backspace"),
      keyLabels: {
        "+": t("calculator.keys.add"),
        "-": t("calculator.keys.subtract"),
        "*": t("calculator.keys.multiply"),
        "/": t("calculator.keys.divide"),
        "(": t("calculator.keys.openParenthesis"),
        ")": t("calculator.keys.closeParenthesis"),
      },
      errors: {
        fallback: t("calculator.errors.fallback"),
        "empty-expression": t("calculator.errors.emptyExpression"),
        "invalid-character": t("calculator.errors.invalidCharacter"),
        "malformed-number": t("calculator.errors.malformedNumber"),
        "unexpected-token": t("calculator.errors.unexpectedToken"),
        "missing-operand": t("calculator.errors.missingOperand"),
        "unbalanced-parenthesis": t("calculator.errors.unbalancedParenthesis"),
        "divide-by-zero": t("calculator.errors.divideByZero"),
        "expression-too-long": t("calculator.errors.expressionTooLong"),
        "number-too-long": t("calculator.errors.numberTooLong"),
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
