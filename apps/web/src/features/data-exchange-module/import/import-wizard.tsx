import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { ArrowLeftIcon, HistoryIcon, UploadIcon } from "lucide-react"
import { Link } from "@tanstack/react-router"

import { Button, buttonVariants } from "@workspace/ui/components/button"
import { Card, CardContent } from "@workspace/ui/components/card"
import { Label } from "@workspace/ui/components/label"
import {
  NativeSelect,
  NativeSelectOption,
} from "@workspace/ui/components/native-select"
import { Input } from "@workspace/ui/components/input"
import { MultiStepFlow } from "@workspace/ui/blocks/multi-step"
import { apiErrorMessage, fill } from "@workspace/ui/lib/api-error"
import {
  DATA_EXCHANGE_LIMITS,
  detectSourceSystem,
  IMPORT_SOURCE_SYSTEMS,
  IMPORT_UPDATE_ENTITIES,
  type ImportAnalysis,
  type ImportMode,
  type ImportSourceSystem,
  type ParseSettings,
} from "@avuny/contracts"

import { PageHeader } from "../page-header"
import {
  SUPPORTED_ENCODINGS,
  detectCsvSettings,
  parseCsvBytes,
  parseJsonBytes,
  parseXlsxFile,
  readXlsxSheetNames,
  toPages,
  PARSE_LIMITS,
  type ParsedFile,
} from "../parser"
import { nextStepAfterParse, parseErrorMessageKey } from "./parse-error-message"
import { MappingStep } from "./mapping-step"
import { RunStep } from "./run-step"
import { OpeningBalancesStep } from "./opening-balances-step"
import {
  fetchImportAnalysis,
  sendImportPage,
  startImportJob,
  useImportEntities,
} from "./import-api"
import { localizedLabel } from "../entity-label"

const STEPS = ["upload", "format", "mapping", "run"] as const
type Step = (typeof STEPS)[number]

const DELIMITERS = [
  { value: ",", key: "comma" },
  { value: ";", key: "semicolon" },
  { value: "\t", key: "tab" },
  { value: "|", key: "pipe" },
] as const

async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes)
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
}

const isXlsx = (f: File) => f.name.toLowerCase().endsWith(".xlsx")
const isJson = (f: File) => f.name.toLowerCase().endsWith(".json")
const isText = (f: File) => /\.(csv|tsv|txt)$/i.test(f.name)

type FileState = { file: File; bytes: ArrayBuffer; sheets: string[] }

export function ImportWizard({
  orgId,
  initialEntity,
}: {
  orgId: string
  initialEntity?: string
}) {
  const { t, i18n } = useTranslation("data-exchange")
  const lang = i18n.resolvedLanguage ?? i18n.language
  const { entities, isLoading } = useImportEntities(orgId)

  const [step, setStep] = useState<Step>("upload")
  const [entity, setEntity] = useState(initialEntity ?? "")
  const [override, setOverride] = useState<ImportSourceSystem | null>(null)
  const [showSourcePicker, setShowSourcePicker] = useState(false)
  const [mode, setMode] = useState<ImportMode>("CREATE_ONLY")
  // Only types with an update writer can change existing records; every other type stays create-only.
  const canUpdate = (IMPORT_UPDATE_ENTITIES as readonly string[]).includes(
    entity
  )
  const effectiveMode: ImportMode = canUpdate ? mode : "CREATE_ONLY"
  const [source, setSource] = useState<FileState | null>(null)
  const [settings, setSettings] = useState<ParseSettings | null>(null)
  const [parsed, setParsed] = useState<ParsedFile | null>(null)
  const detection = useMemo(
    () =>
      parsed && entity ? detectSourceSystem(parsed.headers, entity) : null,
    [parsed, entity]
  )
  // The user's choice always wins; otherwise the detected guess, which is "generic" when unsure.
  const sourceSystem: ImportSourceSystem =
    override ?? detection?.system ?? "generic"
  const [error, setError] = useState<string | null>(null)
  const [progress, setProgress] = useState<{
    page: number
    pages: number
  } | null>(null)
  const [analysis, setAnalysis] = useState<ImportAnalysis | null>(null)
  const [jobId, setJobId] = useState<string | null>(null)

  const describe = (e: unknown) => {
    // #1619: a refused workbook says which check refused it, not just that it was refused.
    const key = parseErrorMessageKey(e)
    if (key) return t(key as never)
    return (
      apiErrorMessage(e, { fallback: t("import.genericError") }) ??
      t("import.genericError")
    )
  }

  /** Returns the parsed table, or `null` when the parse failed and the message is already set. */
  const reparse = async (
    s: FileState,
    next: ParseSettings
  ): Promise<ParsedFile | null> => {
    let table: ParsedFile | null = null
    try {
      table =
        next.format === "xlsx"
          ? await parseXlsxFile(s.file, next)
          : next.format === "json"
            ? parseJsonBytes(new Uint8Array(s.bytes), next)
            : parseCsvBytes(new Uint8Array(s.bytes), next)
      setParsed(table)
      setError(null)
    } catch (e) {
      setParsed(null)
      setError(describe(e))
    }
    setSettings(next)
    return table
  }

  const onFile = async (file: File | undefined) => {
    setError(null)
    setParsed(null)
    if (!file) return
    if (!isXlsx(file) && !isText(file) && !isJson(file))
      return setError(t("import.parseErrors.UNSUPPORTED_TYPE"))
    if (file.size > PARSE_LIMITS.fileBytes)
      return setError(t("import.parseErrors.FILE_TOO_LARGE"))
    try {
      const bytes = await file.arrayBuffer()
      const sheets = isXlsx(file) ? await readXlsxSheetNames(file) : []
      const s = { file, bytes, sheets }
      setSource(s)
      const initial: ParseSettings = isXlsx(file)
        ? {
            format: "xlsx",
            encoding: "utf-8",
            delimiter: ",",
            quote: '"',
            headerRow: 1,
            sheet: sheets[0],
          }
        : isJson(file)
          ? {
              format: "json",
              encoding: "utf-8",
              delimiter: ",",
              quote: '"',
              headerRow: 1,
            }
          : detectCsvSettings(new Uint8Array(bytes))
      const table = await reparse(s, initial)
      // #1619: only a table that parsed opens the format step. Advancing after a failure left the
      // wizard holding the refused file's settings, so the next file - a CSV that had just parsed -
      // was parsed with the failed file's format and failed too, until the page was abandoned.
      setStep(nextStepAfterParse(table))
      if (!table) {
        setSource(null)
        setSettings(null)
      }
    } catch (e) {
      setSource(null)
      setSettings(null)
      setError(describe(e))
    }
  }

  const upload = async () => {
    if (!source || !settings || !parsed) return
    setError(null)
    try {
      const job = await startImportJob(orgId, {
        entity,
        fileName: source.file.name,
        fileSize: source.file.size,
        fileSha256: await sha256Hex(source.bytes),
        parseSettings: settings,
        sourceSystem,
        mode: effectiveMode,
      })
      setJobId(job.id)
      const pages = toPages(parsed.rows)
      for (const [i, page] of pages.entries()) {
        setProgress({ page: i + 1, pages: pages.length })
        await sendImportPage(orgId, job.id, {
          headers: i === 0 ? parsed.headers : undefined,
          rows: page.rows,
          startRowNo: page.startRowNo,
          done: i === pages.length - 1,
        })
      }
      setAnalysis(await fetchImportAnalysis(orgId, job.id))
      setStep("mapping")
    } catch (e) {
      setError(describe(e))
    } finally {
      setProgress(null)
    }
  }

  const analysisSummary = analysis ? (
    <div className="space-y-4">
      <p className="text-sm">
        {fill(t("import.rowsStaged"), { count: analysis.totalRows })}
      </p>
      {analysis.warnings.map((w) => (
        <Alert key={w.code}>
          <AlertDescription>
            {fill(t(`import.warnings.${w.code}` as never), {
              count: w.count ?? w.columns?.length ?? 0,
            })}
          </AlertDescription>
        </Alert>
      ))}
      <h3 className="text-sm font-medium">{t("import.analysis")}</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-start">
              <th className="p-2 text-start">{t("import.column")}</th>
              <th className="p-2 text-start">{t("import.type")}</th>
              <th className="p-2 text-start">{t("import.samples")}</th>
            </tr>
          </thead>
          <tbody>
            {analysis.columns.map((c) => (
              <tr key={c.index} className="border-t">
                <td className="p-2">{c.name || `#${c.index + 1}`}</td>
                <td className="p-2">{t(`import.types.${c.type}` as never)}</td>
                <td className="p-2">{c.samples.join(", ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <PreviewTable
        headers={analysis.headers}
        rows={analysis.sampleRows}
        title={t("import.previewRows")}
      />
    </div>
  ) : null

  const views = useMemo(
    () => ({
      upload: () => (
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="import-entity">{t("import.entity")}</Label>
            {entities.length === 0 && !isLoading ? (
              <p className="text-sm text-muted-foreground">
                {t("import.noEntities")}
              </p>
            ) : (
              <NativeSelect
                id="import-entity"
                value={entity}
                onChange={(e) => setEntity(e.target.value)}
              >
                <NativeSelectOption value="" />
                {entities.map((e) => (
                  <NativeSelectOption key={e.key} value={e.key}>
                    {localizedLabel(e.label, lang)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="import-file">{t("import.file")}</Label>
            <Input
              id="import-file"
              type="file"
              accept=".csv,.tsv,.txt,.xlsx,.json"
              disabled={!entity}
              onChange={(e) => void onFile(e.target.files?.[0])}
            />
            <p className="text-xs text-muted-foreground">
              {fill(t("import.limits"), {
                rows: DATA_EXCHANGE_LIMITS.totalRows,
                columns: DATA_EXCHANGE_LIMITS.columns,
              })}
            </p>
          </div>
        </div>
      ),
      format: () => (
        <div className="space-y-4">
          {settings?.format === "csv" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="import-encoding">{t("import.encoding")}</Label>
                <NativeSelect
                  id="import-encoding"
                  value={settings.encoding}
                  onChange={(e) =>
                    source &&
                    void reparse(source, {
                      ...settings,
                      encoding: e.target.value,
                    })
                  }
                >
                  {SUPPORTED_ENCODINGS.map((enc) => (
                    <NativeSelectOption key={enc} value={enc}>
                      {enc}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
                <p className="text-xs text-muted-foreground">
                  {t("import.windows1256Hint")}
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="import-delimiter">
                  {t("import.delimiter")}
                </Label>
                <NativeSelect
                  id="import-delimiter"
                  value={settings.delimiter}
                  onChange={(e) =>
                    source &&
                    void reparse(source, {
                      ...settings,
                      delimiter: e.target.value,
                    })
                  }
                >
                  {DELIMITERS.map((d) => (
                    <NativeSelectOption key={d.key} value={d.value}>
                      {t(`import.delimiters.${d.key}`)}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
            </div>
          ) : null}
          {settings?.format === "xlsx" && source ? (
            <div className="space-y-2">
              <Label htmlFor="import-sheet">{t("import.sheet")}</Label>
              <NativeSelect
                id="import-sheet"
                value={settings.sheet ?? ""}
                onChange={(e) =>
                  void reparse(source, { ...settings, sheet: e.target.value })
                }
              >
                {source.sheets.map((s) => (
                  <NativeSelectOption key={s} value={s}>
                    {s}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
          ) : null}
          {settings && source ? (
            <div className="space-y-2">
              <Label htmlFor="import-header-row">{t("import.headerRow")}</Label>
              <Input
                id="import-header-row"
                type="number"
                min={1}
                max={1000}
                className="w-24"
                value={settings.headerRow}
                onChange={(e) =>
                  void reparse(source, {
                    ...settings,
                    headerRow: Math.max(1, Number(e.target.value) || 1),
                  })
                }
              />
            </div>
          ) : null}
          {parsed ? (
            <div className="space-y-2" data-testid="import-source-detect">
              <p className="text-sm">
                {override
                  ? fill(t("import.sourceChosen"), {
                      system: t(`import.sourceSystems.${override}`),
                    })
                  : sourceSystem === "generic"
                    ? t("import.sourceUnsure")
                    : fill(t("import.sourceLooksLike"), {
                        system: t(`import.sourceSystems.${sourceSystem}`),
                      })}
              </p>
              {/* Detection decides first. The list of source systems is shown only when detection is unsure or the user asks to change it. */}
              {showSourcePicker || (sourceSystem === "generic" && !override) ? (
                <>
                  <Label htmlFor="import-source-system">
                    {t("import.sourceChange")}
                  </Label>
                  <NativeSelect
                    id="import-source-system"
                    value={sourceSystem}
                    onChange={(e) =>
                      setOverride(e.target.value as ImportSourceSystem)
                    }
                  >
                    {IMPORT_SOURCE_SYSTEMS.map((k) => (
                      <NativeSelectOption key={k} value={k}>
                        {t(`import.sourceSystems.${k}`)}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                  <p className="text-xs text-muted-foreground">
                    {t("import.sourceSystemHint")}
                  </p>
                </>
              ) : (
                <Button
                  type="button"
                  variant="link"
                  className="h-auto p-0"
                  onClick={() => setShowSourcePicker(true)}
                >
                  {t("import.sourceChangeAction")}
                </Button>
              )}
            </div>
          ) : null}
          {parsed && canUpdate ? (
            <div className="space-y-2">
              <Label htmlFor="import-mode">{t("import.mode")}</Label>
              <NativeSelect
                id="import-mode"
                value={mode}
                onChange={(e) => setMode(e.target.value as ImportMode)}
              >
                {(["CREATE_ONLY", "UPDATE_ONLY", "UPSERT"] as const).map(
                  (m) => (
                    <NativeSelectOption key={m} value={m}>
                      {t(`import.modes.${m}`)}
                    </NativeSelectOption>
                  )
                )}
              </NativeSelect>
              <p className="text-xs text-muted-foreground">
                {t(`import.modeHints.${mode}`)}
              </p>
            </div>
          ) : null}
          {parsed ? (
            <>
              <p className="text-sm">
                {fill(t("import.rowsFound"), { count: parsed.rows.length })}
              </p>
              {parsed.warnings.map((w) => {
                const [code, n] = w.split(":")
                return (
                  <Alert key={w}>
                    <AlertDescription>
                      {fill(t(`import.warnings.${code}` as never), {
                        count: n ?? "",
                      })}
                    </AlertDescription>
                  </Alert>
                )
              })}
              <PreviewTable
                headers={parsed.headers}
                rows={parsed.rows.slice(0, 20)}
                title={t("import.previewRows")}
              />
            </>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
            <Button
              variant="outline"
              onClick={() => setStep("upload")}
              disabled={progress !== null}
            >
              <ArrowLeftIcon className="rtl:rotate-180" aria-hidden="true" />
              {t("import.back")}
            </Button>
            <Button
              size="lg"
              loading={progress !== null}
              disabled={!parsed}
              onClick={() => void upload()}
            >
              {progress ? null : <UploadIcon aria-hidden="true" />}
              {progress
                ? fill(t("import.uploading"), progress)
                : t("import.upload")}
            </Button>
          </div>
        </div>
      ),
      mapping: () => {
        const ent = entities.find((e) => e.key === entity)
        return analysis && jobId && ent ? (
          <div className="space-y-6">
            {analysisSummary}
            <MappingStep
              orgId={orgId}
              jobId={jobId}
              entity={ent}
              analysis={analysis}
              onSaved={() => setStep("run")}
            />
          </div>
        ) : null
      },
      run: () =>
        jobId ? (
          entity === "opening_balance" ? (
            <OpeningBalancesStep orgId={orgId} jobId={jobId} />
          ) : (
            <RunStep orgId={orgId} jobId={jobId} />
          )
        ) : null,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      entities,
      isLoading,
      entity,
      sourceSystem,
      settings,
      source,
      parsed,
      progress,
      analysis,
      analysisSummary,
      jobId,
      orgId,
      t,
    ]
  )

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <PageHeader
        title={t("import.title")}
        actions={
          <Link
            to="/organization/$orgId/data/import/history"
            params={{ orgId }}
            className={buttonVariants({ variant: "outline" })}
          >
            <HistoryIcon aria-hidden="true" />
            {t("import.history.title")}
          </Link>
        }
      />
      {error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <Card>
        <CardContent>
          <MultiStepFlow
            className="max-w-4xl"
            steps={STEPS}
            current={step}
            views={views}
            formatLabel={(p) => fill(t("import.stepLabel"), p)}
          />
        </CardContent>
      </Card>
    </div>
  )
}

function PreviewTable({
  headers,
  rows,
  title,
}: {
  headers: string[]
  rows: string[][]
  title: string
}) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-medium">{title}</h3>
      <div className="overflow-x-auto rounded border">
        <table className="w-full text-sm">
          <thead>
            <tr>
              {headers.map((h, i) => (
                <th key={i} className="p-2 text-start font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t">
                {headers.map((_, j) => (
                  <td key={j} className="p-2" dir="auto">
                    {r[j] ?? ""}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
