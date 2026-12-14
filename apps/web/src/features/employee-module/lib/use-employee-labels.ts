import { useCallback } from "react"
import { useTranslation } from "react-i18next"

import type { EmployeeStatus } from "../types.js"

export function useEmployeeLabels() {
  const { t } = useTranslation("employee")

  const getStatusLabel = useCallback(
    (status: EmployeeStatus | string) =>
      t(`labels.statuses.${status}`, { defaultValue: status }),
    [t],
  )

  return { getStatusLabel }
}
