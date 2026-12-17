import { useTranslation } from "react-i18next"

import type { CertificationFormCopy } from "./certification-form-types.js"

export function useCertificationFormCopy(
  mode: "create" | "update"
): CertificationFormCopy {
  const { t } = useTranslation("training")
  return {
    validation: {
      dateFormat: t("validation.dateFormat"),
      courseOrName: t("validation.courseOrName"),
      expiryBeforeIssue: t("validation.expiryBeforeIssue"),
      employeeRequired: t("validation.employeeRequired"),
    },
    title: t(`certification.${mode}.title`),
    description: t(`certification.${mode}.description`),
    employee: {
      label: t("fields.employeeId.label"),
      placeholder: t("fields.employeeId.placeholder"),
    },
    course: {
      label: t("fields.courseId.label"),
      placeholder: t("fields.courseId.placeholder"),
    },
    nameEn: {
      label: t("fields.nameEn.label"),
      placeholder: t("fields.nameEn.placeholder"),
    },
    nameAr: {
      label: t("fields.nameAr.label"),
      placeholder: t("fields.nameAr.placeholder"),
    },
    certificateNumber: {
      label: t("fields.certificateNumber.label"),
      placeholder: t("fields.certificateNumber.placeholder"),
    },
    issuedOn: {
      label: t("fields.issuedOn.label"),
      placeholder: t("fields.issuedOn.placeholder"),
    },
    expiresOn: {
      label: t("fields.expiresOn.label"),
      placeholder: t("fields.expiresOn.placeholder"),
    },
    submit: t(`certification.${mode}.submitLabel`),
    submitting: t(`certification.${mode}.submittingLabel`),
  }
}
