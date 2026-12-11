import { useTranslation } from "react-i18next"

import { useOnboardingLabels } from "../lib/use-onboarding-labels.js"
import { CHECKLIST_ITEM_OWNER_ROLES } from "../types.js"
import type { ChecklistTemplateItemFormCopy } from "./checklist-template-item-form-types.js"

export function useChecklistTemplateItemFormCopy(
  mode: "create" | "update",
): ChecklistTemplateItemFormCopy {
  const { t } = useTranslation("onboarding")
  const { getChecklistItemOwnerRoleLabel } = useOnboardingLabels()
  return {
    title: t(`checklistTemplateItem.${mode}.title`),
    description: t(`checklistTemplateItem.${mode}.description`),
    titleEn: {
      label: t("fields.titleEn.label"),
      placeholder: t("fields.titleEn.placeholder"),
    },
    titleAr: {
      label: t("fields.titleAr.label"),
      placeholder: t("fields.titleAr.placeholder"),
    },
    ownerRole: {
      label: t("fields.ownerRole.label"),
      placeholder: t("fields.ownerRole.placeholder"),
    },
    ownerRoleOptions: CHECKLIST_ITEM_OWNER_ROLES.map((role) => ({
      value: role,
      label: getChecklistItemOwnerRoleLabel(role),
    })),
    dueOffsetDays: {
      label: t("fields.dueOffsetDays.label"),
      placeholder: t("fields.dueOffsetDays.placeholder"),
    },
    sortOrder: {
      label: t("fields.sortOrder.label"),
      placeholder: t("fields.sortOrder.placeholder"),
    },
    isRequired: { label: t("fields.isRequired.label") },
    submit: t(`checklistTemplateItem.${mode}.submitLabel`),
    submitting: t(`checklistTemplateItem.${mode}.submittingLabel`),
  }
}
