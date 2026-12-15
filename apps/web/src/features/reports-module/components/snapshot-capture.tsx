import { useState } from "react"

import { Button } from "@workspace/ui/components/button"

import { useReportsLabels } from "../lib/use-reports-labels.js"
import {
  reportErrorMessageKey,
  useCaptureReportSnapshot,
} from "../reports-api.js"

/**
 * Manual month-end snapshot capture (D-REP-2): picking a month
 * captures its counted employees as a new immutable version;
 * re-capturing writes the next version and never edits history,
 * so past month-end headcount stays fixed (AC1). Shown only with
 * create:hr-report (cosmetic); a server refusal is shown.
 */
export function SnapshotCapture({ orgId }: { orgId: string }) {
  const { t } = useReportsLabels()
  const capture = useCaptureReportSnapshot(orgId)
  const [month, setMonth] = useState("")
  const [captured, setCaptured] = useState(false)

  const onCapture = () => {
    if (!month) return
    setCaptured(false)
    capture.mutate(
      { orgId, data: { month: `${month}-01` } },
      { onSuccess: () => setCaptured(true) },
    )
  }

  const errorKey = capture.error
    ? reportErrorMessageKey(capture.error)
    : null
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs font-medium text-foreground">
          {t("columns.month")}
          <input
            type="month"
            className="min-h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
        </label>
        <Button
          type="button"
          size="sm"
          disabled={!month || capture.isPending}
          onClick={onCapture}
        >
          {t("actions.captureSnapshot")}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {t("snapshots.captureDescription").replace("{month}", month)}
      </p>
      {capture.error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorKey ? t(errorKey) : t("states.errorTitle")}
        </p>
      ) : null}
      {captured ? (
        <p role="status" className="text-sm text-muted-foreground">
          {t("snapshots.captured")}
        </p>
      ) : null}
    </div>
  )
}
