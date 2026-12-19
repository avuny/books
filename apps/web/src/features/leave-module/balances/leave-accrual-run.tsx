import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"

import { useRunLeaveAccrualMutation } from "../leave-api.js"
import {
  currentAccrualPeriod,
  isValidAccrualPeriod,
} from "../lib/leave-accrual.js"
import { useLeaveLabels } from "../lib/use-leave-labels.js"
import type { RunLeaveAccrualResponse } from "../types.js"
import {
  LeaveAccrualRunView,
  type LeaveAccrualRunViewCopy,
} from "./leave-accrual-run-view.js"

export type LeaveAccrualRunProps = {
  orgId: string
}

/**
 * Run the leave accrual for a period and show why each employee did or
 * did not accrue (#1791). Rendered only for `adjust:hr_leave_ledger`
 * holders — the same permission the server enforces on the run
 * endpoint; hiding it here is cosmetic.
 */
// Composition only: strings + API behavior wired into the pure view.
export function LeaveAccrualRun({ orgId }: LeaveAccrualRunProps) {
  const { t } = useTranslation("leave")
  const { getAccrualReasonLabel } = useLeaveLabels()
  const runMutation = useRunLeaveAccrualMutation(orgId)
  const [period, setPeriod] = useState(() => currentAccrualPeriod())
  const [result, setResult] = useState<RunLeaveAccrualResponse | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const periodInvalid = !isValidAccrualPeriod(period)

  const copy: LeaveAccrualRunViewCopy = useMemo(
    () => ({
      title: t("accrual.title"),
      description: t("accrual.description"),
      periodLabel: t("accrual.periodLabel"),
      runLabel: t("accrual.runLabel"),
      runningLabel: t("accrual.runningLabel"),
      invalidPeriod: t("accrual.invalidPeriod"),
      resultTitle: result
        ? t("accrual.resultTitle", { period: result.period })
        : "",
      processedLabel: t("accrual.processedLabel"),
      createdLabel: t("accrual.createdLabel"),
      skippedLabel: t("accrual.skippedLabel"),
      reasonsTitle: t("accrual.reasonsTitle"),
      noReasons: t("accrual.noReasons"),
      getReasonLabel: getAccrualReasonLabel,
    }),
    [t, result, getAccrualReasonLabel]
  )

  const handleRun = async () => {
    if (periodInvalid) return
    setErrorMessage(null)
    try {
      const response = await runMutation.mutateAsync({
        orgId,
        data: { period },
      })
      setResult(response.data)
    } catch (e) {
      setResult(null)
      setErrorMessage(parseApiError(e).message || null)
    }
  }

  return (
    <LeaveAccrualRunView
      copy={copy}
      period={period}
      onPeriodChange={setPeriod}
      onRun={handleRun}
      isPending={runMutation.isPending}
      periodInvalid={periodInvalid}
      result={result}
      errorMessage={errorMessage}
    />
  )
}
