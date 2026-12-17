import { useTranslation } from "react-i18next"

import { useOrgStructureLabels } from "../lib/use-org-structure-labels.js"
import type { OrgStructureStatus } from "../types.js"
import type {
  BranchFormCopy,
  DepartmentFormCopy,
  GradeFormCopy,
  PositionFormCopy,
} from "./org-structure-form-types.js"
import { orgStructureValidationCopy } from "./org-structure-form-validation.js"

export type OrgFormResource = "department" | "position" | "branch" | "grade"

const STATUS_OPTIONS: OrgStructureStatus[] = ["ACTIVE", "INACTIVE"]

function useStatusOptions(): {
  value: OrgStructureStatus
  label: string
}[] {
  const { getStatusLabel } = useOrgStructureLabels()
  return STATUS_OPTIONS.map((value) => ({
    value,
    label: getStatusLabel(value),
  }))
}

/**
 * Localized copy for one resource's create/update form. The `status`
 * field is only present on update (create always starts ACTIVE).
 */
export function useDepartmentFormCopy(
  mode: "create" | "update"
): DepartmentFormCopy {
  const { t } = useTranslation("org-structure")
  const statusOptions = useStatusOptions()
  return {
    title: t(`department.${mode}.title`),
    description: t(`department.${mode}.description`),
    code: {
      label: t("fields.code.label"),
      placeholder: t("fields.code.label"),
      required: true,
    },
    nameEn: {
      label: t("fields.nameEn.label"),
      placeholder: t("fields.nameEn.placeholder"),
      required: true,
    },
    nameAr: {
      label: t("fields.nameAr.label"),
      placeholder: t("fields.nameAr.placeholder"),
      required: true,
    },
    parent: {
      label: t("fields.parentId.label"),
      placeholder: t("fields.parentId.placeholder"),
    },
    headEmployee: {
      label: t("fields.headEmployeeId.label"),
      placeholder: t("fields.headEmployeeId.placeholder"),
    },
    ...(mode === "update"
      ? {
          status: {
            label: t("fields.status.label"),
            placeholder: t("fields.status.placeholder"),
            options: statusOptions,
          },
        }
      : null),
    maskedLabel: t("details.maskedLabel"),
    submitLabel: t(`department.${mode}.submitLabel`),
    submittingLabel: t(`department.${mode}.submittingLabel`),
    validation: orgStructureValidationCopy(t),
  }
}

export function usePositionFormCopy(
  mode: "create" | "update"
): PositionFormCopy {
  const { t } = useTranslation("org-structure")
  const statusOptions = useStatusOptions()
  return {
    title: t(`position.${mode}.title`),
    description: t(`position.${mode}.description`),
    code: {
      label: t("fields.code.label"),
      placeholder: t("fields.code.label"),
      required: true,
    },
    nameEn: {
      label: t("fields.titleEn.label"),
      placeholder: t("fields.titleEn.placeholder"),
      required: true,
    },
    nameAr: {
      label: t("fields.titleAr.label"),
      placeholder: t("fields.titleAr.placeholder"),
      required: true,
    },
    titleEn: {
      label: t("fields.titleEn.label"),
      placeholder: t("fields.titleEn.placeholder"),
      required: true,
    },
    titleAr: {
      label: t("fields.titleAr.label"),
      placeholder: t("fields.titleAr.placeholder"),
      required: true,
    },
    department: {
      label: t("fields.departmentId.label"),
      placeholder: t("fields.departmentId.placeholder"),
    },
    grade: {
      label: t("fields.gradeId.label"),
      placeholder: t("fields.gradeId.placeholder"),
    },
    headcountPlanned: {
      label: t("fields.headcountPlanned.label"),
      placeholder: t("fields.headcountPlanned.placeholder"),
    },
    ...(mode === "update"
      ? {
          status: {
            label: t("fields.status.label"),
            placeholder: t("fields.status.placeholder"),
            options: statusOptions,
          },
        }
      : null),
    maskedLabel: t("details.maskedLabel"),
    submitLabel: t(`position.${mode}.submitLabel`),
    submittingLabel: t(`position.${mode}.submittingLabel`),
    validation: orgStructureValidationCopy(t),
  }
}

export function useBranchFormCopy(mode: "create" | "update"): BranchFormCopy {
  const { t } = useTranslation("org-structure")
  const statusOptions = useStatusOptions()
  return {
    title: t(`branch.${mode}.title`),
    description: t(`branch.${mode}.description`),
    code: {
      label: t("fields.code.label"),
      placeholder: t("fields.code.label"),
      required: true,
    },
    // Single name: the locales carry no placeholder for fields.name,
    // so the label doubles as the placeholder.
    name: {
      label: t("fields.name"),
      placeholder: t("fields.name"),
      required: true,
    },
    address: {
      label: t("fields.address.label"),
      placeholder: t("fields.address.placeholder"),
    },
    ...(mode === "update"
      ? {
          status: {
            label: t("fields.status.label"),
            placeholder: t("fields.status.placeholder"),
            options: statusOptions,
          },
        }
      : null),
    maskedLabel: t("details.maskedLabel"),
    submitLabel: t(`branch.${mode}.submitLabel`),
    submittingLabel: t(`branch.${mode}.submittingLabel`),
    validation: orgStructureValidationCopy(t),
  }
}

export function useGradeFormCopy(mode: "create" | "update"): GradeFormCopy {
  const { t } = useTranslation("org-structure")
  const statusOptions = useStatusOptions()
  return {
    title: t(`grade.${mode}.title`),
    description: t(`grade.${mode}.description`),
    code: {
      label: t("fields.code.label"),
      placeholder: t("fields.code.label"),
      required: true,
    },
    // Single name: the locales carry no placeholder for fields.name,
    // so the label doubles as the placeholder.
    name: {
      label: t("fields.name"),
      placeholder: t("fields.name"),
      required: true,
    },
    rank: {
      label: t("fields.rank.label"),
      placeholder: t("fields.rank.placeholder"),
      required: true,
    },
    salaryBandMin: {
      label: t("fields.salaryBandMin.label"),
      placeholder: t("fields.salaryBandMin.placeholder"),
    },
    salaryBandMax: {
      label: t("fields.salaryBandMax.label"),
      placeholder: t("fields.salaryBandMax.placeholder"),
    },
    salaryNote: t("fields.salaryBand.note"),
    ...(mode === "update"
      ? {
          status: {
            label: t("fields.status.label"),
            placeholder: t("fields.status.placeholder"),
            options: statusOptions,
          },
        }
      : null),
    maskedLabel: t("details.maskedLabel"),
    submitLabel: t(`grade.${mode}.submitLabel`),
    submittingLabel: t(`grade.${mode}.submittingLabel`),
    validation: orgStructureValidationCopy(t),
  }
}
