import { useTranslation } from "react-i18next"

import { LEAD_SOURCES } from "../types.js"
import { useLeadLabels } from "../lib/use-lead-labels.js"
import type { LeadFormCopy } from "./lead-form-types.js"

export function useLeadFormCopy(mode: "create" | "update"): LeadFormCopy {
  const { t } = useTranslation("crm")
  const { getSourceLabel } = useLeadLabels()

  return {
    validation: {
      invalidId: t("validation.invalidId"),
      contactNameRequired: t("validation.contactNameRequired"),
      contactNameTooLong: t("validation.contactNameTooLong"),
      companyNameTooLong: t("validation.companyNameTooLong"),
      emailInvalid: t("validation.emailInvalid"),
      emailTooLong: t("validation.emailTooLong"),
      phoneInvalid: t("validation.phoneInvalid"),
      phoneTooLong: t("validation.phoneTooLong"),
    },
    title: t(`${mode}.title`),
    description: t(`${mode}.description`),
    owner: {
      label: t("fields.owner.label"),
      placeholder: t("fields.owner.placeholder"),
      required: true,
    },
    contactName: {
      label: t("fields.contactName.label"),
      placeholder: t("fields.contactName.placeholder"),
      required: true,
    },
    companyName: {
      label: t("fields.companyName.label"),
      placeholder: t("fields.companyName.placeholder"),
    },
    email: {
      label: t("fields.email.label"),
      placeholder: t("fields.email.placeholder"),
    },
    phone: {
      label: t("fields.phone.label"),
      placeholder: t("fields.phone.placeholder"),
    },
    source: {
      label: t("fields.source.label"),
      placeholder: t("fields.source.placeholder"),
      options: LEAD_SOURCES.map((value) => ({
        value,
        label: getSourceLabel(value),
      })),
    },
    campaign: {
      label: t("fields.campaign.label"),
      placeholder: t("fields.campaign.placeholder"),
    },
    submitLabel: t(`${mode}.submitLabel`),
    submittingLabel: t(`${mode}.submittingLabel`),
  }
}
