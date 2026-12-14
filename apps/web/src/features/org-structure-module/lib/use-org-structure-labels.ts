import { useCallback } from "react"
import { useTranslation } from "react-i18next"

import type { OrgStructureStatus } from "../types.js"

export function useOrgStructureLabels() {
  const { t } = useTranslation("org-structure")

  const getStatusLabel = useCallback(
    (status: OrgStructureStatus | string) =>
      t(`labels.statuses.${status}`, { defaultValue: status }),
    [t],
  )

  return { getStatusLabel }
}
