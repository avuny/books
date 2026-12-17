import { useTranslation } from "react-i18next"

import type { ReviewTemplateFormCopy } from "./review-template-form-types.js"

export function useReviewTemplateFormCopy(
  mode: "create" | "update"
): ReviewTemplateFormCopy {
  const { t } = useTranslation("performance")
  return {
    validation: {
      nameRequired: t("validation.nameRequired"),
      ratingLabelRequired: t("validation.ratingLabelRequired"),
      ratingScaleMaxAboveMin: t("validation.ratingScaleMaxAboveMin"),
      sectionKeyRequired: t("validation.sectionKeyRequired"),
      sectionTitleRequired: t("validation.sectionTitleRequired"),
    },
    title: t(`reviewTemplate.${mode}.title`),
    description: t(`reviewTemplate.${mode}.description`),
    name: {
      label: t("fields.name.label"),
      placeholder: t("fields.name.placeholder"),
    },
    sectionsTitle: t("fields.sections.label"),
    sectionKey: {
      label: t("fields.sectionKey.label"),
      placeholder: t("fields.sectionKey.placeholder"),
    },
    sectionTitle: {
      label: t("fields.title.label"),
      placeholder: t("fields.title.placeholder"),
    },
    sectionDescription: {
      label: t("fields.description.label"),
      placeholder: t("fields.description.placeholder"),
    },
    sortOrder: {
      label: t("fields.sortOrder.label"),
      placeholder: t("fields.sortOrder.placeholder"),
    },
    ratingScaleTitle: t("fields.ratingScale.label"),
    ratingMin: { label: t("fields.ratingMin.label") },
    ratingMax: { label: t("fields.ratingMax.label") },
    ratingValue: { label: t("fields.ratingValue.label") },
    ratingLabel: { label: t("fields.ratingLabel.label") },
    isActive: { label: t("fields.isActive.label") },
    add: t("actions.add"),
    remove: t("actions.remove"),
    submit: t(`reviewTemplate.${mode}.submitLabel`),
    submitting: t(`reviewTemplate.${mode}.submittingLabel`),
  }
}
