// Composition only: strings + provider state wired into the pure view.
import { useState } from "react"
import { useTranslation } from "react-i18next"

import {
  branchFormViewState,
  initialBranchFormValues,
  trimmedBranchFormValues,
} from "../lib"
import type {
  BranchFormField,
  BranchFormProvider,
  BranchFormValues,
} from "../types"
import { BranchFormView } from "./branch-form-view"

/**
 * Settings create/edit branch form (#665 slice 4), deliberately
 * unconnected and unmounted: B1 (#658) branch contracts have not landed,
 * so no provider exists yet and this slice invents no endpoint. When B1
 * lands, the Settings screen passes a provider backed by its create/update
 * routes — the typed fields, OD-9 type select and en/ar validation copy
 * here are the seam that wiring lands on.
 */
export function BranchForm({ provider }: { provider: BranchFormProvider }) {
  const { t } = useTranslation("operational-branch")
  const [values, setValues] = useState<BranchFormValues>(() =>
    initialBranchFormValues(provider.mode)
  )
  const [attempted, setAttempted] = useState(false)
  const state = branchFormViewState({
    mode: provider.mode,
    values,
    submitting: provider.submitting,
    serverErrors: provider.serverErrors,
    showErrors: attempted,
    hasSubmit: provider.submit !== undefined,
  })
  return (
    <BranchFormView
      state={state}
      onChange={(field: BranchFormField, value: string) =>
        setValues((current) => ({ ...current, [field]: value }))
      }
      onSubmit={() => {
        setAttempted(true)
        if (state.canSubmit) {
          provider.submit?.(trimmedBranchFormValues(values))
        }
      }}
      onCancel={provider.cancel}
      copy={{
        createTitle: t("form.createTitle"),
        editTitle: t("form.editTitle"),
        description: t("form.description"),
        name: t("form.fields.name"),
        code: t("form.fields.code"),
        codeHint: t("form.fields.codeHint"),
        type: t("form.fields.type"),
        typeLabels: {
          store: t("form.types.store"),
          distribution_center: t("form.types.distributionCenter"),
          office: t("form.types.office"),
          showroom: t("form.types.showroom"),
          workshop: t("form.types.workshop"),
          other: t("form.types.other"),
        },
        address: t("form.fields.address"),
        optional: t("form.optional"),
        nameRequired: t("form.errors.nameRequired"),
        codeRequired: t("form.errors.codeRequired"),
        typeInvalid: t("form.errors.typeInvalid"),
        create: t("form.actions.create"),
        save: t("form.actions.save"),
        saving: t("form.actions.saving"),
        cancel: t("form.actions.cancel"),
      }}
    />
  )
}
