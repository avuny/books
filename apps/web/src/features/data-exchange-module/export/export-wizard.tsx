import { useMemo, useState } from "react"
import { Link } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { Checkbox } from "@workspace/ui/components/checkbox"
import { Label } from "@workspace/ui/components/label"
import { NativeSelect, NativeSelectOption } from "@workspace/ui/components/native-select"
import { apiErrorMessage, fill } from "@workspace/ui/lib/api-error"
import { DataExchangeErrorCode, type ExportSyncBody } from "@avuny/contracts"

import { advanceExportJob, fetchExportFile, runSyncExport, startExportJob, useExportEntities } from "./export-api"
import { saveFile } from "./save-file"

type Format = ExportSyncBody["format"]
type Delimiter = ExportSyncBody["csv"]["delimiter"]

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Pick an entity, a format and the fields, then download the file. Small exports are answered at once, large ones run as a job. */
export function ExportWizard({ orgId, initialEntity }: { orgId: string; initialEntity?: string }) {
  const { t } = useTranslation("data-exchange")
  const { entities, isLoading } = useExportEntities(orgId)

  const [entity, setEntity] = useState(initialEntity ?? "")
  const [format, setFormat] = useState<Format>("csv")
  const [delimiter, setDelimiter] = useState<Delimiter>("comma")
  const [bom, setBom] = useState(true)
  const [includeInactive, setIncludeInactive] = useState(false)
  const [picked, setPicked] = useState<Set<string> | null>(null)
  const [busy, setBusy] = useState(false)
  const [rows, setRows] = useState<number | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const current = entities.find((e) => e.key === entity)
  const fields = (current?.fields ?? []).filter((f) => f.exportable !== false)
  const selected = picked ?? new Set(fields.map((f) => f.key))
  const ordered = useMemo(() => fields.filter((f) => selected.has(f.key)).map((f) => f.key), [fields, selected])

  const toggle = (key: string) => {
    const next = new Set(selected)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    setPicked(next)
  }

  const body = (f: Format): ExportSyncBody => ({
    entity,
    format: f,
    fields: ordered,
    includeInactive,
    csv: { delimiter, bom, lineEnding: "crlf", quoteAll: false },
  })

  const run = async () => {
    setBusy(true)
    setError(null)
    setMessage(null)
    setRows(null)
    try {
      try {
        const r = await runSyncExport(orgId, body(format))
        saveFile(r.fileName, r.contentType, r.content, r.encoding)
        setRows(r.rowCount)
        return
      } catch (e) {
        const code = (e as { response?: { data?: { code?: string } } }).response?.data?.code
        if (code !== DataExchangeErrorCode.EXPORT_TOO_LARGE || format === "xlsx") throw e
      }
      // Too many rows for one answer: run it as a job.
      setMessage(t("export.running"))
      const job = await startExportJob(orgId, body(format))
      for (;;) {
        const step = await advanceExportJob(orgId, job.id)
        setRows(step.job.rowCount)
        if (step.done) {
          if (step.job.status !== "READY") throw new Error(step.job.errorCode ?? "failed")
          const text = await fetchExportFile(orgId, job.id)
          saveFile(step.job.fileName ?? "export", format === "json" ? "application/x-ndjson" : "text/csv", text, "utf8")
          break
        }
        await wait(200)
      }
      setMessage(null)
    } catch (e) {
      setMessage(null)
      setError(apiErrorMessage(e, { fallback: t("export.genericError") }))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="max-w-xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">{t("export.title")}</h1>
        <Link to="/organization/$orgId/data/export/history" params={{ orgId }} className="underline">
          {t("export.history")}
        </Link>
      </div>
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {!isLoading && entities.length === 0 ? <p>{t("export.noEntities")}</p> : null}
      <div className="space-y-1">
        <Label htmlFor="export-entity">{t("export.entity")}</Label>
        <NativeSelect
          id="export-entity"
          value={entity}
          onChange={(e) => {
            setEntity(e.target.value)
            setPicked(null)
          }}
        >
          <NativeSelectOption value="">{t("export.choose")}</NativeSelectOption>
          {entities.map((e) => (
            <NativeSelectOption key={e.key} value={e.key}>
              {e.label.en}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      {current ? (
        <>
          <div className="space-y-1">
            <Label htmlFor="export-format">{t("export.format")}</Label>
            <NativeSelect id="export-format" value={format} onChange={(e) => setFormat(e.target.value as Format)}>
              <NativeSelectOption value="csv">CSV</NativeSelectOption>
              <NativeSelectOption value="xlsx">XLSX</NativeSelectOption>
              <NativeSelectOption value="json">JSON</NativeSelectOption>
            </NativeSelect>
            {format === "xlsx" ? <p className="text-muted-foreground text-sm">{fill(t("export.xlsxLimit"), { rows: 2000 })}</p> : null}
          </div>
          {format === "csv" ? (
            <div className="space-y-2">
              <div className="space-y-1">
                <Label htmlFor="export-delimiter">{t("export.delimiter")}</Label>
                <NativeSelect id="export-delimiter" value={delimiter} onChange={(e) => setDelimiter(e.target.value as Delimiter)}>
                  <NativeSelectOption value="comma">{t("import.delimiters.comma")}</NativeSelectOption>
                  <NativeSelectOption value="semicolon">{t("import.delimiters.semicolon")}</NativeSelectOption>
                  <NativeSelectOption value="tab">{t("import.delimiters.tab")}</NativeSelectOption>
                </NativeSelect>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox id="export-bom" checked={bom} onCheckedChange={(v) => setBom(v === true)} />
                <Label htmlFor="export-bom">{t("export.bom")}</Label>
              </div>
            </div>
          ) : null}
          <div className="flex items-center gap-2">
            <Checkbox id="export-inactive" checked={includeInactive} onCheckedChange={(v) => setIncludeInactive(v === true)} />
            <Label htmlFor="export-inactive">{t("export.includeInactive")}</Label>
          </div>
          <fieldset className="space-y-1">
            <legend className="text-sm font-medium">{t("export.fields")}</legend>
            {fields.map((f) => (
              <div key={f.key} className="flex items-center gap-2">
                <Checkbox id={`f-${f.key}`} checked={selected.has(f.key)} onCheckedChange={() => toggle(f.key)} />
                <Label htmlFor={`f-${f.key}`}>{f.label.en}</Label>
              </div>
            ))}
          </fieldset>
          <Button disabled={busy || ordered.length === 0} onClick={() => void run()}>
            {busy ? t("export.running") : t("export.download")}
          </Button>
        </>
      ) : null}
      {message ? <p>{message}</p> : null}
      {rows !== null ? <p>{fill(t("export.rows"), { count: rows })}</p> : null}
    </div>
  )
}
