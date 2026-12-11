import { useState } from "react"
import { Download } from "lucide-react"

import { Button } from "@workspace/ui/components/button"

import { useReportsLabels } from "../lib/use-reports-labels.js"
import {
  downloadReportExport,
  reportErrorMessageKey,
} from "../reports-api.js"
import type { ReportFiltersState, ReportKey } from "../types.js"

export type ExportButtonProps = {
  orgId: string
  reportKey: ReportKey
  filters: ReportFiltersState
}

/**
 * CSV export action (D-REP-15). Shown only when the caller holds
 * export:hr-report plus the matching per-report key (cosmetic);
 * the download itself goes through reports-api and a server
 * refusal is rendered in an alert region, never swallowed.
 */
export function ExportButton({ orgId, reportKey, filters }: ExportButtonProps) {
  const { t, getReportLabel } = useReportsLabels()
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [downloaded, setDownloaded] = useState<string | null>(null)

  const onExport = async () => {
    setIsPending(true)
    setError(null)
    setDownloaded(null)
    try {
      const filename = await downloadReportExport(orgId, reportKey, filters)
      setDownloaded(filename)
    } catch (exportError) {
      setError(exportError)
    } finally {
      setIsPending(false)
    }
  }

  const errorKey = error ? reportErrorMessageKey(error) : null
  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={isPending}
        aria-label={t("export.title").replace(
          "{report}",
          getReportLabel(reportKey),
        )}
        onClick={() => void onExport()}
      >
        <Download className="size-4" aria-hidden />
        {t("actions.export")}
      </Button>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorKey ? t(errorKey) : t("states.errorTitle")}
        </p>
      ) : null}
      {downloaded ? (
        <p role="status" className="text-sm text-muted-foreground">
          {downloaded}
        </p>
      ) : null}
    </div>
  )
}
