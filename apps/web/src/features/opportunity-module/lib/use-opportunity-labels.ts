import { useCallback } from "react"
import { useTranslation } from "react-i18next"

import type { OpportunityStage } from "../types.js"

export function useOpportunityLabels() {
  const { t } = useTranslation("opportunity")
  const getStageLabel = useCallback(
    (stage: OpportunityStage | string) =>
      t(`labels.stages.${stage}`, { defaultValue: stage }),
    [t]
  )
  return { getStageLabel }
}
