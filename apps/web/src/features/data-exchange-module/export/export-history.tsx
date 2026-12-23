import { useEffect, useState } from "react"
import { Link } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { PlusIcon } from "lucide-react"

import { Button, buttonVariants } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"
import {
  NativeSelect,
  NativeSelectOption,
} from "@workspace/ui/components/native-select"
import { apiErrorMessage, fill } from "@workspace/ui/lib/api-error"
import { EXPORT_JOB_STATUSES, type ExportJobDto } from "@avuny/contracts"

import {
  fetchExportFile,
  fetchExportList,
  useExportEntities,
} from "./export-api"
import { PageHeader } from "../page-header"
import { saveFile } from "./save-file"
import { localizedLabel } from "../entity-label"

const PAGE_SIZE = 20
const when = (iso: string | null, language: string) =>
  iso ? new Date(iso).toLocaleString(language) : "-"

export function ExportHistory({ orgId }: { orgId: string }) {
  const { t, i18n } = useTranslation("data-exchange")
  const lang = i18n.resolvedLanguage ?? i18n.language
  const [page, setPage] = useState(1)
  const [data, setData] = useState<{
    items: ExportJobDto[]
    total: number
  } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [entity, setEntity] = useState("")
  const [status, setStatus] = useState("")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const { entities } = useExportEntities(orgId)
  const entityLabel = (key: string) =>
    localizedLabel(
      entities.find((e) => e.key === key)?.label ?? { en: key },
      lang
    )
  const filtered = entity !== "" || status !== "" || from !== "" || to !== ""

  useEffect(() => {
    let alive = true
    setError(null)
    fetchExportList(orgId, {
      page,
      pageSize: PAGE_SIZE,
      ...(entity ? { entity } : {}),
      ...(status ? { status: status as ExportJobDto["status"] } : {}),
      // Local calendar days: from the start of the first day to the end of the last.
      ...(from
        ? { createdFrom: new Date(`${from}T00:00:00`).toISOString() }
        : {}),
      ...(to
        ? { createdTo: new Date(`${to}T23:59:59.999`).toISOString() }
        : {}),
    })
      .then((r) => alive && setData(r))
      .catch(
        (e) =>
          alive &&
          setError(apiErrorMessage(e, { fallback: t("export.genericError") }))
      )
    return () => {
      alive = false
    }
  }, [orgId, page, entity, status, from, to, t])

  const change = (set: (v: string) => void) => (v: string) => {
    set(v)
    setPage(1)
  }

  const download = async (j: ExportJobDto) => {
    try {
      const text = await fetchExportFile(orgId, j.id)
      saveFile(
        j.fileName ?? "export",
        j.format === "json" ? "application/x-ndjson" : "text/csv",
        text,
        "utf8"
      )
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
          <Link
            to="/organization/$orgId/data/export"
            params={{ orgId }}
            className={buttonVariants({ variant: "outline" })}
          >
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
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label htmlFor="export-hist-entity">{t("export.filterEntity")}</Label>
          <NativeSelect
            id="export-hist-entity"
            value={entity}
            onChange={(e) => change(setEntity)(e.target.value)}
          >
            <NativeSelectOption value="">
              {t("export.filterAll")}
            </NativeSelectOption>
            {entities.map((e) => (
              <NativeSelectOption key={e.key} value={e.key}>
                {localizedLabel(e.label, lang)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1">
          <Label htmlFor="export-hist-status">{t("export.filterStatus")}</Label>
          <NativeSelect
            id="export-hist-status"
            value={status}
            onChange={(e) => change(setStatus)(e.target.value)}
          >
            <NativeSelectOption value="">
              {t("export.filterAll")}
            </NativeSelectOption>
            {EXPORT_JOB_STATUSES.map((s) => (
              <NativeSelectOption key={s} value={s}>
                {t(`export.statuses.${s}`)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1">
          <Label htmlFor="export-hist-from">{t("export.filterFrom")}</Label>
          <Input
            id="export-hist-from"
            type="date"
            value={from}
            max={to || undefined}
            onChange={(e) => change(setFrom)(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="export-hist-to">{t("export.filterTo")}</Label>
          <Input
            id="export-hist-to"
            type="date"
            value={to}
            min={from || undefined}
            onChange={(e) => change(setTo)(e.target.value)}
          />
        </div>
        {filtered ? (
          <Button
            variant="outline"
            onClick={() => {
              setEntity("")
              setStatus("")
              setFrom("")
              setTo("")
              setPage(1)
            }}
          >
            {t("export.filterClear")}
          </Button>
        ) : null}
      </div>
      {data && data.items.length === 0 ? (
        <p>{t(filtered ? "export.emptyFiltered" : "export.empty")}</p>
      ) : null}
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
                <td className="p-2">{entityLabel(j.entity)}</td>
                <td className="p-2">{j.format.toUpperCase()}</td>
                <td className="p-2">{t(`export.statuses.${j.status}`)}</td>
                <td className="p-2">{j.rowCount}</td>
                <td className="p-2">{when(j.createdAt, lang)}</td>
                <td className="p-2">{when(j.expiresAt, lang)}</td>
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
        <Button
          variant="outline"
          disabled={page <= 1}
          onClick={() => setPage(page - 1)}
        >
          {t("import.history.prev")}
        </Button>
        <span>{fill(t("import.history.page"), { page, pages })}</span>
        <Button
          variant="outline"
          disabled={page >= pages}
          onClick={() => setPage(page + 1)}
        >
          {t("import.history.next")}
        </Button>
      </div>
    </div>
  )
}
