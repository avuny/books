import { useTranslation } from "react-i18next"

import { CAMPAIGN_CHANNELS } from "../types.js"
import { useCampaignLabels } from "../lib/use-campaign-labels.js"
import type { CampaignFormCopy } from "./campaign-form-types.js"

export function useCampaignFormCopy(
  mode: "create" | "update"
): CampaignFormCopy {
  const { t } = useTranslation("campaign")
  const { getChannelLabel } = useCampaignLabels()

  return {
    title: t(`${mode}.title`),
    description: t(`${mode}.description`),
    validation: {
      invalidId: t("validation.invalidId"),
      nameRequired: t("validation.nameRequired"),
      nameTooLong: t("validation.nameTooLong"),
      dateFormat: t("validation.dateFormat"),
      costDigits: t("validation.costDigits"),
      currencyCode: t("validation.currencyCode"),
      endBeforeStart: t("validation.endBeforeStart"),
      costCurrencyTogether: t("validation.costCurrencyTogether"),
    },
    owner: {
      label: t("fields.owner.label"),
      placeholder: t("fields.owner.placeholder"),
      required: true,
    },
    name: {
      label: t("fields.name.label"),
      placeholder: t("fields.name.placeholder"),
      required: true,
    },
    channel: {
      label: t("fields.channel.label"),
      placeholder: t("fields.channel.placeholder"),
      required: true,
      options: CAMPAIGN_CHANNELS.map((value) => ({
        value,
        label: getChannelLabel(value),
      })),
    },
    startDate: {
      label: t("fields.startDate.label"),
      placeholder: t("fields.startDate.placeholder"),
    },
    endDate: {
      label: t("fields.endDate.label"),
      placeholder: t("fields.endDate.placeholder"),
    },
    costMinor: {
      label: t("fields.costMinor.label"),
      placeholder: t("fields.costMinor.placeholder"),
    },
    currencyCode: {
      label: t("fields.currencyCode.label"),
      placeholder: t("fields.currencyCode.placeholder"),
    },
    submitLabel: t(`${mode}.submitLabel`),
    submittingLabel: t(`${mode}.submittingLabel`),
  }
}
