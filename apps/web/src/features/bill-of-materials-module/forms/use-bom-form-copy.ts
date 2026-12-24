import { useTranslation } from "react-i18next"

import type { BomFormCopy } from "./bom-form-types"

/** Builds the form copy from the bill-of-materials namespace. */
export function useBomFormCopy(mode: "create" | "update"): BomFormCopy {
  const { t } = useTranslation("bill-of-materials")

  return {
    title: t(`${mode}.title`),
    description: t(`${mode}.description`),
    code: {
      label: t("fields.code.label"),
      placeholder: t("fields.code.placeholder"),
      required: true,
    },
    name: {
      label: t("fields.name.label"),
      placeholder: t("fields.name.placeholder"),
      required: true,
    },
    outputItem: { label: t("fields.outputItem.label"), required: true },
    unit: {
      label: t("fields.unit.label"),
      placeholder: t("fields.unit.placeholder"),
      required: true,
    },
    outputQty: {
      label: t("fields.outputQty.label"),
      placeholder: "1",
      required: true,
    },
    notes: {
      label: t("fields.notes.label"),
      placeholder: t("fields.notes.placeholder"),
    },
    componentsTitle: t("form.components"),
    addComponent: t("actions.addComponent"),
    component: { label: t("fields.component.label"), required: true },
    quantity: { label: t("fields.quantity.label"), required: true },
    scrap: { label: t("fields.scrap.label") },
    removeComponent: t("actions.removeComponent"),
    costLinesTitle: t("form.costLines"),
    addCostLine: t("actions.addCostLine"),
    costType: {
      label: t("fields.costType.label"),
      placeholder: t("fields.costType.placeholder"),
    },
    costDescription: { label: t("fields.costDescription.label") },
    rate: { label: t("fields.rate.label") },
    amount: { label: t("fields.amount.label") },
    scalesWithQty: t("fields.scalesWithQty.label"),
    removeCostLine: t("actions.removeCostLine"),
    submitLabel: t(
      `form.${mode === "create" ? "submitCreate" : "submitUpdate"}`
    ),
    submittingLabel: t("form.submitting"),
    cancelLabel: t("actions.cancel"),
    invalid: t("form.invalid"),
  }
}
