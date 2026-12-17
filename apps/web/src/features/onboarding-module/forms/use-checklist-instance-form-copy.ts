import { useTranslation } from "react-i18next"

import type {
  ChecklistInstanceFormCopy,
  UpdateChecklistInstanceFormCopy,
} from "./checklist-instance-form-types.js"

export function useChecklistInstanceFormCopy(
  mode: "create"
): ChecklistInstanceFormCopy
export function useChecklistInstanceFormCopy(
  mode: "update"
): UpdateChecklistInstanceFormCopy
export function useChecklistInstanceFormCopy(
  mode: "create" | "update"
): ChecklistInstanceFormCopy | UpdateChecklistInstanceFormCopy {
  const { t } = useTranslation("onboarding")
  if (mode === "update") {
    return {
      validation: {
        dateFormat: t("validation.dateFormat"),
        employeeRequired: t("validation.employeeRequired"),
        templateRequired: t("validation.templateRequired"),
      },
      title: t("checklistInstance.update.title"),
      description: t("checklistInstance.update.description"),
      dueDate: {
        label: t("fields.dueDate.label"),
        placeholder: t("fields.dueDate.placeholder"),
      },
      notes: {
        label: t("fields.notes.label"),
        placeholder: t("fields.notes.placeholder"),
      },
      submit: t("checklistInstance.update.submitLabel"),
      submitting: t("checklistInstance.update.submittingLabel"),
    }
  }
  return {
    validation: {
      dateFormat: t("validation.dateFormat"),
      employeeRequired: t("validation.employeeRequired"),
      templateRequired: t("validation.templateRequired"),
    },
    title: t("checklistInstance.create.title"),
    description: t("checklistInstance.create.description"),
    template: {
      label: t("fields.template.label"),
      placeholder: t("fields.template.placeholder"),
    },
    employee: {
      label: t("fields.employee.label"),
      placeholder: t("fields.employee.placeholder"),
    },
    startDate: {
      label: t("fields.startDate.label"),
      placeholder: t("fields.startDate.placeholder"),
    },
    dueDate: {
      label: t("fields.dueDate.label"),
      placeholder: t("fields.dueDate.placeholder"),
    },
    submit: t("checklistInstance.create.submitLabel"),
    submitting: t("checklistInstance.create.submittingLabel"),
  }
}
