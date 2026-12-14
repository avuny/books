import { useCallback } from "react"
import { useTranslation } from "react-i18next"

import type { CampaignChannel, CampaignStatus } from "../types.js"

export function useCampaignLabels() {
  const { t } = useTranslation("campaign")

  const getStatusLabel = useCallback(
    (status: CampaignStatus | string) =>
      t(`labels.statuses.${status}`, { defaultValue: status }),
    [t]
  )

  const getChannelLabel = useCallback(
    (channel: CampaignChannel | string) =>
      t(`labels.channels.${channel}`, { defaultValue: channel }),
    [t]
  )

  return { getStatusLabel, getChannelLabel }
}
