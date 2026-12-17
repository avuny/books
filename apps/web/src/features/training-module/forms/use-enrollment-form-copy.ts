import { useTranslation } from "react-i18next"

import { allowedEnrollmentStatusTargets } from "../lib/training-transitions.js"
import { useTrainingLabels } from "../lib/use-training-labels.js"
import { ENROLLMENT_RESULTS } from "../types.js"
import type { EnrollmentStatus } from "../types.js"
import type {
  EnrollmentFormCopy,
  UpdateEnrollmentFormCopy,
} from "./enrollment-form-types.js"

export function useEnrollmentFormCopy(mode: "create"): EnrollmentFormCopy
export function useEnrollmentFormCopy(
  mode: "update",
  status: EnrollmentStatus
): UpdateEnrollmentFormCopy
export function useEnrollmentFormCopy(
  mode: "create" | "update",
  status?: EnrollmentStatus
): EnrollmentFormCopy | UpdateEnrollmentFormCopy {
  const { t } = useTranslation("training")
  const { getEnrollmentStatusLabel, getEnrollmentResultLabel } =
    useTrainingLabels()
  const base = {
    title: t(`enrollment.${mode}.title`),
    description: t(`enrollment.${mode}.description`),
    session: {
      label: t("fields.sessionId.label"),
      placeholder: t("fields.sessionId.placeholder"),
    },
    employee: {
      label: t("fields.employeeId.label"),
      placeholder: t("fields.employeeId.placeholder"),
    },
    notes: {
      label: t("fields.notes.label"),
      placeholder: t("fields.notes.placeholder"),
    },
    validation: {
      employeeRequired: t("validation.employeeRequired"),
      resultOnlyWhenAttended: t("validation.resultOnlyWhenAttended"),
      sessionRequired: t("validation.sessionRequired"),
    },
    submit: t(`enrollment.${mode}.submitLabel`),
    submitting: t(`enrollment.${mode}.submittingLabel`),
  }
  if (mode === "update") {
    return {
      ...base,
      status: {
        label: t("fields.status.label"),
        placeholder: t("fields.status.placeholder"),
      },
      statusOptions: allowedEnrollmentStatusTargets(status ?? "ENROLLED").map(
        (value) => ({ value, label: getEnrollmentStatusLabel(value) })
      ),
      result: {
        label: t("fields.result.label"),
        placeholder: t("fields.result.placeholder"),
      },
      resultOptions: ENROLLMENT_RESULTS.map((value) => ({
        value,
        label: getEnrollmentResultLabel(value),
      })),
    }
  }
  return base
}
