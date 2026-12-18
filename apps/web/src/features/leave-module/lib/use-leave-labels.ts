import { useCallback } from "react"
import { useTranslation } from "react-i18next"

import type { LeaveLedgerEntryType, LeaveRequestStatus } from "../types.js"

export function useLeaveLabels() {
  const { t } = useTranslation("leave")

  const getStatusLabel = useCallback(
    (status: LeaveRequestStatus | string) =>
      t(`labels.requestStatuses.${status}`, { defaultValue: status }),
    [t],
  )

  const getLedgerKindLabel = useCallback(
    (kind: LeaveLedgerEntryType | string) =>
      t(`labels.entryTypes.${kind}`, { defaultValue: kind }),
    [t],
  )

  const getAccrualReasonLabel = useCallback(
    (reason: string) =>
      t(`accrual.reasons.${reason}`, { defaultValue: reason }),
    [t],
  )

  return { getStatusLabel, getLedgerKindLabel, getAccrualReasonLabel }
}
