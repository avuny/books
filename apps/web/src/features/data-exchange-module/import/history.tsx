import { useCallback, useEffect, useState } from "react"
import { Link } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { ArrowLeftIcon, DownloadIcon, PlusIcon } from "lucide-react"

import { Button, buttonVariants } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"
import {
  NativeSelect,
  NativeSelectOption,
} from "@workspace/ui/components/native-select"
import { apiErrorMessage, fill } from "@workspace/ui/lib/api-error"
import { IMPORT_JOB_STATUSES, type ImportJobDto } from "@avuny/contracts"

import { PageHeader } from "../page-header"
import { ReconciliationPanel } from "./reconciliation-panel"
import { reconciliationAvailability } from "./reconciliation-model"
import {
  fetchImportJob,
  fetchImportJobList,
  fetchRejectedReport,
  useImportEntities,
} from "./import-api"
import { localizedLabel } from "../entity-label"
import {
  clearFilters,
  hasFilters,
  withFilter,
  withPage,
  type HistorySearch,
} from "./history-filters-model"

const PAGE_SIZE = 20

type CountKey =
  | "total"
  | "valid"
  | "invalid"
  | "created"
  | "updated"
  | "unchanged"
  | "skipped"
  | "failed"
  | "warnings"

const when = (iso: string | null, language: string) =>
  iso ? new Date(iso).toLocaleString(language) : "-"

export function ImportHistory({
  orgId,
  search,
  onSearchChange,
}: {
  orgId: string
  /** The filters and page from the URL. Omit both to keep them in local state only. */
  search?: HistorySearch
  onSearchChange?: (next: HistorySearch) => void
}) {
  const { t, i18n } = useTranslation("data-exchange")
  const lang = i18n.resolvedLanguage ?? i18n.language
  const [local, setLocal] = useState<HistorySearch>({})
  const current = search ?? local
  const update = onSearchChange ?? setLocal
  const page = current.page ?? 1
  const [data, setData] = useState<{
    items: ImportJobDto[]
    total: number
  } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const entity = current.entity ?? ""
  const status = current.status ?? ""
  const from = current.from ?? ""
  const to = current.to ?? ""
  const { entities } = useImportEntities(orgId)
  const entityLabel = (key: string) =>
    localizedLabel(
      entities.find((e) => e.key === key)?.label ?? { en: key },
      lang
    )
  const filtered = hasFilters(current)

  useEffect(() => {
    let alive = true
    setError(null)
    fetchImportJobList(orgId, {
      page,
      pageSize: PAGE_SIZE,
      ...(entity ? { entity } : {}),
      ...(status ? { status } : {}),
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
          setError(apiErrorMessage(e, { fallback: t("import.genericError") }))
      )
    return () => {
      alive = false
    }
  }, [orgId, page, entity, status, from, to, t])

  const change = (key: "entity" | "status" | "from" | "to") => (v: string) =>
    update(withFilter(current, key, v))

  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE))
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("import.history.title")}
        actions={
          <Link
            to="/organization/$orgId/data/import"
            params={{ orgId }}
            className={buttonVariants({ variant: "outline" })}
          >
            <PlusIcon aria-hidden="true" />
            {t("import.history.newImport")}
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
          <Label htmlFor="hist-entity">
            {t("import.history.filterEntity")}
          </Label>
          <NativeSelect
            id="hist-entity"
            value={entity}
            onChange={(e) => change("entity")(e.target.value)}
          >
            <NativeSelectOption value="">
              {t("import.history.filterAll")}
            </NativeSelectOption>
            {entities.map((e) => (
              <NativeSelectOption key={e.key} value={e.key}>
                {localizedLabel(e.label, lang)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1">
          <Label htmlFor="hist-status">
            {t("import.history.filterStatus")}
          </Label>
          <NativeSelect
            id="hist-status"
            value={status}
            onChange={(e) => change("status")(e.target.value)}
          >
            <NativeSelectOption value="">
              {t("import.history.filterAll")}
            </NativeSelectOption>
            {IMPORT_JOB_STATUSES.map((s) => (
              <NativeSelectOption key={s} value={s}>
                {t(`import.history.statuses.${s}`)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1">
          <Label htmlFor="hist-from">{t("import.history.filterFrom")}</Label>
          <Input
            id="hist-from"
            type="date"
            value={from}
            max={to || undefined}
            onChange={(e) => change("from")(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="hist-to">{t("import.history.filterTo")}</Label>
          <Input
            id="hist-to"
            type="date"
            value={to}
            min={from || undefined}
            onChange={(e) => change("to")(e.target.value)}
          />
        </div>
        {filtered ? (
          <Button variant="outline" onClick={() => update(clearFilters())}>
            {t("import.history.filterClear")}
          </Button>
        ) : null}
      </div>
      {data && data.items.length === 0 ? (
        <p>
          {t(
            filtered ? "import.history.emptyFiltered" : "import.history.empty"
          )}
        </p>
      ) : null}
      {data && data.items.length > 0 ? (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b">
              <th className="p-2 text-start">{t("import.history.entity")}</th>
              <th className="p-2 text-start">{t("import.history.file")}</th>
              <th className="p-2 text-start">{t("import.history.status")}</th>
              <th className="p-2 text-start">{t("import.history.rows")}</th>
              <th className="p-2 text-start">{t("import.history.created")}</th>
              <th className="p-2" />
            </tr>
          </thead>
          <tbody>
            {data.items.map((j) => (
              <tr key={j.id} className="border-b">
                <td className="p-2">{entityLabel(j.entity)}</td>
                <td className="p-2">{j.fileName ?? "-"}</td>
                <td className="p-2">
                  {t(`import.history.statuses.${j.status}`)}
                  {j.stalled ? ` (${t("import.history.stalled")})` : ""}
                </td>
                <td className="p-2">{j.totalRows}</td>
                <td className="p-2">{when(j.createdAt, lang)}</td>
                <td className="p-2 text-end">
                  <Link
                    to="/organization/$orgId/data/import/history/$jobId"
                    params={{ orgId, jobId: j.id }}
                    className="underline"
                  >
                    {t("import.history.view")}
                  </Link>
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
          onClick={() => update(withPage(current, page - 1))}
        >
          {t("import.history.prev")}
        </Button>
        <span>{fill(t("import.history.page"), { page, pages })}</span>
        <Button
          variant="outline"
          disabled={page >= pages}
          onClick={() => update(withPage(current, page + 1))}
        >
          {t("import.history.next")}
        </Button>
      </div>
    </div>
  )
}

export function ImportJobDetail({
  orgId,
  jobId,
}: {
  orgId: string
  jobId: string
}) {
  const { t, i18n } = useTranslation("data-exchange")
  const lang = i18n.resolvedLanguage ?? i18n.language
  const [job, setJob] = useState<ImportJobDto | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    fetchImportJob(orgId, jobId)
      .then((j) => alive && setJob(j))
      .catch(
        (e) =>
          alive &&
          setError(
            apiErrorMessage(e, { fallback: t("import.history.notFound") })
          )
      )
    return () => {
      alive = false
    }
  }, [orgId, jobId, t])

  const downloadRejected = useCallback(async () => {
    try {
      const r = await fetchRejectedReport(orgId, jobId)
      const url = URL.createObjectURL(
        new Blob(["\uFEFF", r.csv], { type: "text/csv;charset=utf-8" })
      )
      const a = document.createElement("a")
      a.href = url
      a.download = r.fileName
      a.click()
      URL.revokeObjectURL(url)
    } catch (e) {
      setError(apiErrorMessage(e, { fallback: t("import.genericError") }))
    }
  }, [orgId, jobId, t])

  const counts: [CountKey, number][] = job
    ? [
        ["total", job.totalRows],
        ["valid", job.validRows],
        ["invalid", job.invalidRows],
        ["created", job.createdCount],
        ["updated", job.updatedCount],
        ["unchanged", job.unchangedCount],
        ["skipped", job.skippedCount],
        ["failed", job.failedCount],
        ["warnings", job.warningCount],
      ]
    : []
  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          to="/organization/$orgId/data/import/history"
          params={{ orgId }}
          className={buttonVariants({ variant: "ghost", size: "sm" })}
        >
          <ArrowLeftIcon className="rtl:rotate-180" aria-hidden="true" />
          {t("import.history.back")}
        </Link>
      </div>
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {!job && !error ? <p>{t("import.history.loading")}</p> : null}
      {job ? (
        <>
          <h1 className="text-xl font-semibold">
            {job.entity} - {t(`import.history.statuses.${job.status}`)}
          </h1>
          <p>{job.fileName ?? "-"}</p>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {counts.map(([k, n]) => (
              <div key={k} className="rounded border p-2">
                <dt className="text-xs text-muted-foreground">
                  {t(`import.history.counts.${k}`)}
                </dt>
                <dd className="text-lg font-medium">{n}</dd>
              </div>
            ))}
          </dl>
          <p>
            {t("import.history.startedAt")}: {when(job.startedAt, lang)}
          </p>
          <p>
            {t("import.history.finishedAt")}: {when(job.finishedAt, lang)}
          </p>
          <p>
            {t("import.history.expiresAt")}: {when(job.expiresAt, lang)}
          </p>
          {job.invalidRows + job.failedCount > 0 ? (
            <Button variant="outline" onClick={() => void downloadRejected()}>
              <DownloadIcon aria-hidden="true" />
              {t("import.history.downloadRejected")}
            </Button>
          ) : null}
          {reconciliationAvailability(job).show ? (
            <ReconciliationPanel
              orgId={orgId}
              jobId={jobId}
              canVerify={reconciliationAvailability(job).canVerify}
            />
          ) : null}
        </>
      ) : null}
    </div>
  )
}
