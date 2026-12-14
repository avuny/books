import { useCallback } from "react"
import { useTranslation } from "react-i18next"

import type { LeadSource, LeadStatus } from "../types.js"

export function useLeadLabels() {
  const { t } = useTranslation("crm")

  const getStatusLabel = useCallback(
    (status: LeadStatus | string) =>
      t(`labels.statuses.${status}`, { defaultValue: status }),
    [t],
  )

  const getSourceLabel = useCallback(
    (source: LeadSource | string) =>
      t(`labels.sources.${source}`, { defaultValue: source }),
    [t],
  )

  return { getStatusLabel, getSourceLabel }
}
