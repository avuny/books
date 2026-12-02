import { useEffect, useState } from "react"
import { Link } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { PlusIcon } from "lucide-react"

import { Button, buttonVariants } from "@workspace/ui/components/button"
import { apiErrorMessage, fill } from "@workspace/ui/lib/api-error"
import type { ExportJobDto } from "@avuny/contracts"

import { fetchExportFile, fetchExportList } from "./export-api"
import { PageHeader } from "../page-header"
import { PageHeader } from "../page-header"
import { saveFile } from "./save-file"

const PAGE_SIZE = 20
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : "-")

export function ExportHistory({ orgId }: { orgId: string }) {
  const { t } = useTranslation("data-exchange")
  const [page, setPage] = useState(1)
  const [data, setData] = useState<{ items: ExportJobDto[]; total: number } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    setError(null)
    fetchExportList(orgId, { page, pageSize: PAGE_SIZE })
      .then((r) => alive && setData(r))
      .catch((e) => alive && setError(apiErrorMessage(e, { fallback: t("export.genericError") })))
    return () => {
      alive = false
    }
  }, [orgId, page, t])

  const download = async (j: ExportJobDto) => {
    try {
      const text = await fetchExportFile(orgId, j.id)
      saveFile(j.fileName ?? "export", j.format === "json" ? "application/x-ndjson" : "text/csv", text, "utf8")
    } catch (e) {
      setError(apiErrorMessage(e, { fallback: t("export.genericError") }))
    }
  }

  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE))
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("export.historyTitle")}
        actions={
          <Link to="/organization/$orgId/data/export" params={{ orgId }} className={buttonVariants({ variant: "outline" })}>
            <PlusIcon aria-hidden="true" />
            {t("export.newExport")}
          </Link>
        }
      />
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {data && data.items.length === 0 ? <p>{t("export.empty")}</p> : null}
      {data && data.items.length > 0 ? (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b">
              <th className="p-2 text-start">{t("export.entity")}</th>
              <th className="p-2 text-start">{t("export.format")}</th>
              <th className="p-2 text-start">{t("export.status")}</th>
              <th className="p-2 text-start">{t("export.rowsLabel")}</th>
              <th className="p-2 text-start">{t("export.created")}</th>
              <th className="p-2 text-start">{t("export.expires")}</th>
              <th className="p-2" />
            </tr>
          </thead>
          <tbody>
            {data.items.map((j) => (
              <tr key={j.id} className="border-b">
                <td className="p-2">{j.entity}</td>
                <td className="p-2">{j.format.toUpperCase()}</td>
                <td className="p-2">{t(`export.statuses.${j.status}`)}</td>
                <td className="p-2">{j.rowCount}</td>
                <td className="p-2">{when(j.createdAt)}</td>
                <td className="p-2">{when(j.expiresAt)}</td>
                <td className="p-2 text-end">
                  {j.status === "READY" ? (
                    <Button variant="outline" onClick={() => void download(j)}>
                      {t("export.downloadFile")}
                    </Button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      <div className="flex items-center gap-3">
        <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
          {t("import.history.prev")}
        </Button>
        <span>{fill(t("import.history.page"), { page, pages })}</span>
        <Button variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>
          {t("import.history.next")}
        </Button>
      </div>
    </div>
  )
}
