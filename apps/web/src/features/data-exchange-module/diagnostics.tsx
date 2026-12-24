import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { apiErrorMessage, unwrap } from "@workspace/ui/lib/api-error"
import type { DataExchangeDiagnosticsResponse } from "@avuny/contracts"
import { getDataExchangeDiagnostics } from "@/api"

function StatusTable({
  title,
  byStatus,
  empty,
}: {
  title: string
  byStatus: Record<string, number>
  empty: string
}) {
  const rows = Object.entries(byStatus).sort(([a], [b]) => a.localeCompare(b))
  return (
    <section className="space-y-2">
      <h2 className="font-medium">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <table className="w-full max-w-sm text-sm">
          <tbody>
            {rows.map(([status, n]) => (
              <tr key={status} className="border-b">
                <td className="p-2 text-start">{status}</td>
                <td className="p-2 text-end tabular-nums">{n}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

/** Counts only: job numbers per status, stalled imports and the limits in force. No row data. */
export function DataExchangeDiagnostics({ orgId }: { orgId: string }) {
  const { t } = useTranslation("data-exchange")
  const [data, setData] = useState<DataExchangeDiagnosticsResponse | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    setError(null)
    getDataExchangeDiagnostics(orgId)
      .then(
        (r) =>
          alive && setData(unwrap<DataExchangeDiagnosticsResponse>(r as never))
      )
      .catch(
        (e) =>
          alive &&
          setError(apiErrorMessage(e, { fallback: t("import.genericError") }))
      )
    return () => {
      alive = false
    }
  }, [orgId, t])

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">{t("diagnostics.title")}</h1>
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {data?.imports ? (
        <>
          <StatusTable
            title={t("diagnostics.imports")}
            byStatus={data.imports.byStatus}
            empty={t("diagnostics.none")}
          />
          <p className="text-sm">
            {t("diagnostics.stalled")}:{" "}
            <span className="tabular-nums">{data.imports.stalled}</span>
          </p>
        </>
      ) : null}
      {data?.exports ? (
        <StatusTable
          title={t("diagnostics.exports")}
          byStatus={data.exports.byStatus}
          empty={t("diagnostics.none")}
        />
      ) : null}
      {data ? (
        <section className="space-y-1 text-sm">
          <h2 className="font-medium">{t("diagnostics.limits")}</h2>
          <p>
            {t("diagnostics.openImportJobs")}: {data.limits.openImportJobs}
          </p>
          <p>
            {t("diagnostics.activeExportJobs")}: {data.limits.activeExportJobs}
          </p>
          <p>
            {t("diagnostics.importRetentionDays")}:{" "}
            {data.limits.importRetentionDays}
          </p>
          <p>
            {t("diagnostics.stalledAfterMinutes")}:{" "}
            {data.limits.stalledAfterMinutes}
          </p>
        </section>
      ) : null}
    </div>
  )
}
