import { useTranslation } from "react-i18next"

import { useOnboardingLabels } from "../lib/use-onboarding-labels.js"
import { CHECKLIST_TEMPLATE_TYPES } from "../types.js"
import type { ChecklistTemplateFormCopy } from "./checklist-template-form-types.js"

export function useChecklistTemplateFormCopy(
  mode: "create" | "update"
): ChecklistTemplateFormCopy {
  const { t } = useTranslation("onboarding")
  const { getChecklistTemplateTypeLabel } = useOnboardingLabels()
  return {
    validation: {
      nameRequired: t("validation.nameRequired"),
    },
    title: t(`checklistTemplate.${mode}.title`),
    description: t(`checklistTemplate.${mode}.description`),
    type: {
      label: t("fields.type.label"),
      placeholder: t("fields.type.placeholder"),
    },
    typeOptions: CHECKLIST_TEMPLATE_TYPES.map((type) => ({
      value: type,
      label: getChecklistTemplateTypeLabel(type),
    })),
    nameEn: {
      label: t("fields.nameEn.label"),
      placeholder: t("fields.nameEn.placeholder"),
    },
    nameAr: {
      label: t("fields.nameAr.label"),
      placeholder: t("fields.nameAr.placeholder"),
    },
    descriptionEn: {
      label: t("fields.descriptionEn.label"),
      placeholder: t("fields.descriptionEn.placeholder"),
    },
    descriptionAr: {
      label: t("fields.descriptionAr.label"),
      placeholder: t("fields.descriptionAr.placeholder"),
    },
    isActive: { label: t("fields.isActive.label") },
    submit: t(`checklistTemplate.${mode}.submitLabel`),
    submitting: t(`checklistTemplate.${mode}.submittingLabel`),
  }
}
