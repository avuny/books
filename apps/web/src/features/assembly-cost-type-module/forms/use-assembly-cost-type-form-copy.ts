import { useTranslation } from "react-i18next"

import { ASSEMBLY_COST_KINDS } from "@avuny/contracts"

import type { AssemblyCostTypeFormCopy } from "./assembly-cost-type-form-types"

/** Builds the form copy from the assembly-cost-type namespace. */
export function useAssemblyCostTypeFormCopy(
  mode: "create" | "update",
  expenseAccountOptions: { value: string; label: string }[] = []
): AssemblyCostTypeFormCopy {
  const { t } = useTranslation("assembly-cost-type")

  return {
    validation: {
      nameRequired: t("validation.nameRequired"),
    },
    title: t(`${mode}.title`),
    description: t(`${mode}.description`),
    name: {
      label: t("fields.name.label"),
      placeholder: t("fields.name.placeholder"),
      required: true,
    },
    kind: { label: t("fields.kind.label"), required: true },
    expenseAccount: {
      label: t("fields.expenseAccount.label"),
      placeholder: t("fields.expenseAccount.placeholder"),
      description: t("fields.expenseAccount.description"),
    },
    rate: {
      label: t("fields.rate.label"),
      placeholder: t("fields.rate.placeholder"),
      description: t("fields.rate.description"),
    },
    unitLabel: {
      label: t("fields.unitLabel.label"),
      placeholder: t("fields.unitLabel.placeholder"),
    },
    notes: {
      label: t("fields.notes.label"),
      placeholder: t("fields.notes.placeholder"),
    },
    submitLabel: t(
      `form.${mode === "create" ? "submitCreate" : "submitUpdate"}`
    ),
    submittingLabel: t("form.submitting"),
    invalidRate: t("form.invalidRate"),
    kindOptions: ASSEMBLY_COST_KINDS.map((kind) => ({
      value: kind,
      label: t(`labels.kind.${kind}`),
    })),
    expenseAccountOptions: [
      { value: "", label: t("fields.expenseAccount.none") },
      ...expenseAccountOptions,
    ],
  }
}
