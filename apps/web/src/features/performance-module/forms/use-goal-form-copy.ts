import { useTranslation } from "react-i18next"

import { goalStatusOptions } from "../lib/performance-transitions.js"
import { usePerformanceLabels } from "../lib/use-performance-labels.js"
import type { GoalStatus } from "../types.js"
import type { GoalFormCopy, UpdateGoalFormCopy } from "./goal-form-types.js"

export function useGoalFormCopy(mode: "create"): GoalFormCopy
export function useGoalFormCopy(
  mode: "update",
  status: GoalStatus
): UpdateGoalFormCopy
export function useGoalFormCopy(
  mode: "create" | "update",
  status?: GoalStatus
): GoalFormCopy | UpdateGoalFormCopy {
  const { t } = useTranslation("performance")
  const { getGoalStatusLabel } = usePerformanceLabels()
  const base = {
    validation: {
      dateFormat: t("validation.dateFormat"),
      employeeRequired: t("validation.employeeRequired"),
      titleRequired: t("validation.titleRequired"),
    },
    title: t(`goal.${mode}.title`),
    description: t(`goal.${mode}.description`),
    cycle: {
      label: t("fields.cycleId.label"),
      placeholder: t("fields.cycleId.placeholder"),
    },
    employee: {
      label: t("fields.employeeId.label"),
      placeholder: t("fields.employeeId.placeholder"),
    },
    titleField: {
      label: t("fields.title.label"),
      placeholder: t("fields.title.placeholder"),
    },
    target: {
      label: t("fields.target.label"),
      placeholder: t("fields.target.placeholder"),
    },
    weightBps: {
      label: t("fields.weightBps.label"),
      placeholder: t("fields.weightBps.placeholder"),
    },
    dueDate: {
      label: t("fields.dueDate.label"),
      placeholder: t("fields.dueDate.placeholder"),
    },
    progress: {
      label: t("fields.progress.label"),
      placeholder: t("fields.progress.placeholder"),
    },
    submit: t(`goal.${mode}.submitLabel`),
    submitting: t(`goal.${mode}.submittingLabel`),
  }
  if (mode === "update") {
    return {
      ...base,
      status: {
        label: t("fields.status.label"),
        placeholder: t("fields.status.placeholder"),
      },
      statusOptions: goalStatusOptions(status ?? "DRAFT").map((value) => ({
        value,
        label: getGoalStatusLabel(value),
      })),
    }
  }
  return base
}
