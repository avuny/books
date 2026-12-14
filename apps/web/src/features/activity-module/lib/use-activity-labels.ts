import { useCallback } from "react"
import { useTranslation } from "react-i18next"

import type { ActivityStatus, ActivityType } from "../types.js"

export function useActivityLabels() {
  const { t } = useTranslation("activity")

  const getTypeLabel = useCallback(
    (type: ActivityType | string) =>
      t(`labels.types.${type}`, { defaultValue: type }),
    [t],
  )

  const getStatusLabel = useCallback(
    (status: ActivityStatus | string) =>
      t(`labels.statuses.${status}`, { defaultValue: status }),
    [t],
  )

  return { getTypeLabel, getStatusLabel }
}
