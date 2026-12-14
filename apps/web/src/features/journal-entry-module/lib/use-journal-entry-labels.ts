import { useCallback } from "react"
import { useTranslation } from "react-i18next"

import type { JournalEntryStatus } from "../types"

export function useJournalEntryLabels() {
  const { t } = useTranslation("accounting")

  const getStatusLabel = useCallback(
    (status: JournalEntryStatus | string) =>
      t(`labels.journalStatuses.${status}`, { defaultValue: status }),
    [t]
  )

  return { getStatusLabel }
}
