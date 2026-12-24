import { useCallback, useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { useQueryClient } from "@tanstack/react-query"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import {
  CheckCircle2Icon,
  DownloadIcon,
  PlayIcon,
  RotateCcwIcon,
  XIcon,
} from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import { Checkbox } from "@workspace/ui/components/checkbox"
import { Label } from "@workspace/ui/components/label"
import { apiErrorMessage, fill } from "@workspace/ui/lib/api-error"
import type { ImportJobDto, ImportPreviewResponse } from "@avuny/contracts"

import { ReconciliationPanel } from "./reconciliation-panel"
import {
  advanceImportJob,
  beginImport,
  cancelImportJob,
  fetchImportPreview,
  fetchRejectedReport,
  runValidation,
} from "./import-api"

type Phase = "validating" | "review" | "processing" | "done"

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Validate, review, confirm, run and summarize. State lives in the job, so a reload can resume. */
export function RunStep({ orgId, jobId }: { orgId: string; jobId: string }) {
  const queryClient = useQueryClient()
  const { t } = useTranslation("data-exchange")
  const issueLabel = (code: string) =>
    String(
      t(
        `import.run.issueCodes.${code}` as never,
        { defaultValue: code } as never
      )
    )
  const [phase, setPhase] = useState<Phase>("validating")
  const [job, setJob] = useState<ImportJobDto | null>(null)
  const [checked, setChecked] = useState(0)
  const [remaining, setRemaining] = useState<number | null>(null)
  const [preview, setPreview] = useState<ImportPreviewResponse | null>(null)
  const [ack, setAck] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const fail = useCallback(
    (e: unknown) =>
      alive.current &&
      setError(apiErrorMessage(e, { fallback: t("import.genericError") })),
    [t]
  )

  const validate = useCallback(async () => {
    setError(null)
    setPhase("validating")
    try {
      let cursor: number | undefined
      for (;;) {
        const r = await runValidation(orgId, jobId, cursor)
        if (!alive.current) return
        setJob(r.job)
        if (r.cursor === null) break
        cursor = r.cursor
        setChecked(r.cursor)
      }
      setPreview(await fetchImportPreview(orgId, jobId))
      setPhase("review")
    } catch (e) {
      fail(e)
    }
  }, [orgId, jobId, fail])

  useEffect(() => {
    void validate()
  }, [validate])

  const run = async (resume = false) => {
    setError(null)
    try {
      if (!resume) setJob((await beginImport(orgId, jobId)).job)
      setPhase("processing")
      let backoff = 0
      for (;;) {
        try {
          const r = await advanceImportJob(orgId, jobId)
          backoff = 0
          if (!alive.current) return
          setJob(r.job)
          setRemaining(r.remaining)
          if (r.remaining === 0) break
        } catch (e) {
          backoff += 1
          if (backoff > 3) throw e
          await wait(2000 * 2 ** (backoff - 1))
        }
      }
      setPhase("done")
    } catch (e) {
      fail(e)
    } finally {
      // Rows may be written even when the run stops early, and the imported records live in other
      // modules' lists (items, customers, ...). Mark every cached list stale so an open or later
      // screen refetches instead of showing the old rows for up to the default stale time.
      void queryClient.invalidateQueries()
    }
  }

  const downloadRejected = async () => {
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
      fail(e)
    }
  }

  const cancel = async () => {
    try {
      setJob((await cancelImportJob(orgId, jobId)).job)
    } catch (e) {
      fail(e)
    }
  }

  return (
    <div
      className="space-y-4"
      aria-busy={phase === "validating" || phase === "processing"}
    >
      <h2 className="text-lg font-medium">{t("import.run.title")}</h2>
      {error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {phase === "validating" ? (
        <p>
          {checked > 0
            ? fill(t("import.run.checked"), { done: checked })
            : t("import.run.validating")}
        </p>
      ) : null}
      {phase === "review" && job ? (
        <div className="space-y-3">
          <p>{fill(t("import.run.valid"), { count: job.validRows })}</p>
          <p>{fill(t("import.run.invalid"), { count: job.invalidRows })}</p>
          {preview && Object.keys(preview.issueCounts).length > 0 ? (
            <ul className="list-disc ps-5 text-sm">
              {Object.entries(preview.issueCounts).map(([code, n]) => (
                <li key={code}>
                  {issueLabel(code)}: {n}
                </li>
              ))}
            </ul>
          ) : null}
          {preview && preview.samples.length > 0 ? (
            <div className="overflow-x-auto rounded border">
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    <th className="p-2 text-start">#</th>
                    <th className="p-2 text-start">{t("import.run.action")}</th>
                    <th className="p-2 text-start">{t("import.run.values")}</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.samples.map((r) => (
                    <tr key={r.rowNo} className="border-t">
                      <td className="p-2">{r.rowNo}</td>
                      <td className="p-2">{r.action}</td>
                      <td className="p-2">
                        {Object.entries(r.input)
                          .map(([k, v]) => `${k}: ${String(v)}`)
                          .join(", ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {job.invalidRows > 0 ? (
            <Button variant="outline" onClick={() => void downloadRejected()}>
              <DownloadIcon aria-hidden="true" />
              {t("import.run.downloadRejected")}
            </Button>
          ) : null}
          <div className="flex items-center gap-2 rounded-lg border bg-muted/50 p-3">
            <Checkbox
              id="ack"
              checked={ack}
              onCheckedChange={(v) => setAck(v === true)}
            />
            <Label htmlFor="ack">{t("import.run.confirm")}</Label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
            <Button variant="outline" onClick={() => void cancel()}>
              <XIcon aria-hidden="true" />
              {t("import.run.cancel")}
            </Button>
            <Button
              size="lg"
              disabled={!ack || job.validRows === 0}
              onClick={() => void run(false)}
            >
              <PlayIcon aria-hidden="true" />
              {t("import.run.start")}
            </Button>
          </div>
        </div>
      ) : null}
      {phase === "processing" ? (
        <p>
          {fill(t("import.run.importing"), {
            remaining: remaining ?? job?.validRows ?? 0,
          })}
        </p>
      ) : null}
      {phase === "done" && job ? (
        <div className="space-y-1">
          <p className="flex items-center gap-2 font-medium">
            <CheckCircle2Icon
              className="size-4 text-muted-foreground"
              aria-hidden="true"
            />
            {job.failedCount > 0
              ? t("import.run.doneErrors")
              : t("import.run.done")}
          </p>
          <p>{fill(t("import.run.created"), { count: job.createdCount })}</p>
          {job.mode !== "CREATE_ONLY" ? (
            <p>{fill(t("import.run.updated"), { count: job.updatedCount })}</p>
          ) : null}
          {job.unchangedCount > 0 ? (
            <p>
              {fill(t("import.run.unchanged"), { count: job.unchangedCount })}
            </p>
          ) : null}
          {job.failedCount > 0 ? (
            <p>{fill(t("import.run.failed"), { count: job.failedCount })}</p>
          ) : null}
          {job.failedCount > 0 || job.invalidRows > 0 ? (
            <Button variant="outline" onClick={() => void downloadRejected()}>
              <DownloadIcon aria-hidden="true" />
              {t("import.run.downloadRejected")}
            </Button>
          ) : null}
          {job.entity === "item_opening_stock" && job.createdCount > 0 ? (
            <ReconciliationPanel
              orgId={orgId}
              jobId={jobId}
              autoVerify
              createdCount={job.createdCount}
            />
          ) : null}
        </div>
      ) : null}
      {error && phase !== "validating" ? (
        <Button
          variant="outline"
          onClick={() =>
            phase === "review" ? void validate() : void run(true)
          }
        >
          <RotateCcwIcon aria-hidden="true" />
          {t("import.run.retry")}
        </Button>
      ) : null}
    </div>
  )
}
