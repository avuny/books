import { useTranslation } from "react-i18next"

import { useEmployeeLabels } from "../lib/use-employee-labels.js"
import type { EmployeeStatus } from "../types.js"
import type { EmployeeFormCopy } from "./employee-form-types.js"

export function useEmployeeFormCopy(
  mode: "create" | "update",
  statusOptions: Extract<EmployeeStatus, "ACTIVE" | "SUSPENDED">[] = []
): EmployeeFormCopy {
  const { t } = useTranslation("employee")
  const { getStatusLabel } = useEmployeeLabels()

  return {
    validation: {
      dateFormat: t("validation.dateFormat"),
      firstNameRequired: t("validation.firstNameRequired"),
      idFormat: t("validation.idFormat"),
      lastNameRequired: t("validation.lastNameRequired"),
    },
    title: t(`${mode}.title`),
    description: t(`${mode}.description`),
    firstNameEn: {
      label: t("fields.firstNameEn.label"),
      placeholder: t("fields.firstNameEn.placeholder"),
      required: true,
    },
    lastNameEn: {
      label: t("fields.lastNameEn.label"),
      placeholder: t("fields.lastNameEn.placeholder"),
      required: true,
    },
    firstNameAr: {
      label: t("fields.firstNameAr.label"),
      placeholder: t("fields.firstNameAr.placeholder"),
      required: true,
    },
    lastNameAr: {
      label: t("fields.lastNameAr.label"),
      placeholder: t("fields.lastNameAr.placeholder"),
      required: true,
    },
    manager: {
      label: t("fields.managerId.label"),
      placeholder: t("fields.managerId.placeholder"),
    },
    nationalId: {
      label: t("fields.nationalId.label"),
      placeholder: t("fields.nationalId.placeholder"),
    },
    birthDate: {
      label: t("fields.birthDate.label"),
      placeholder: t("fields.birthDate.placeholder"),
    },
    hireDate: {
      label: t("fields.hireDate.label"),
      placeholder: t("fields.hireDate.placeholder"),
      required: true,
    },
    departmentId: {
      label: t("fields.departmentId.label"),
      placeholder: t("fields.departmentId.placeholder"),
    },
    positionId: {
      label: t("fields.positionId.label"),
      placeholder: t("fields.positionId.placeholder"),
    },
    branchId: {
      label: t("fields.branchId.label"),
      placeholder: t("fields.branchId.placeholder"),
    },
    ...(statusOptions.length > 0
      ? {
          status: {
            label: t("fields.status.label"),
            placeholder: t("fields.status.placeholder"),
            options: statusOptions.map((value) => ({
              value,
              label: getStatusLabel(value),
            })),
          },
        }
      : null),
    maskedLabel: t("details.maskedLabel"),
    submitLabel: t(`${mode}.submitLabel`),
    submittingLabel: t(`${mode}.submittingLabel`),
  }
}
