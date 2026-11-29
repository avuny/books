import { useCallback, useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { Checkbox } from "@workspace/ui/components/checkbox"
import { Label } from "@workspace/ui/components/label"
import { apiErrorMessage, fill } from "@workspace/ui/lib/api-error"
import type { ImportJobDto } from "@avuny/contracts"

import { advanceImportJob, beginImport, cancelImportJob, runValidation } from "./import-api"

type Phase = "validating" | "review" | "processing" | "done"

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Validate, review, confirm, run and summarize. State lives in the job, so a reload can resume. */
export function RunStep({ orgId, jobId }: { orgId: string; jobId: string }) {
  const { t } = useTranslation("data-exchange")
  const [phase, setPhase] = useState<Phase>("validating")
  const [job, setJob] = useState<ImportJobDto | null>(null)
  const [checked, setChecked] = useState(0)
  const [remaining, setRemaining] = useState<number | null>(null)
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
    (e: unknown) => alive.current && setError(apiErrorMessage(e, { fallback: t("import.genericError") })),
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
    <div className="space-y-4" aria-busy={phase === "validating" || phase === "processing"}>
      <h2 className="text-lg font-medium">{t("import.run.title")}</h2>
      {error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {phase === "validating" ? (
        <p>{checked > 0 ? fill(t("import.run.checked"), { done: checked }) : t("import.run.validating")}</p>
      ) : null}
      {phase === "review" && job ? (
        <div className="space-y-3">
          <p>{fill(t("import.run.valid"), { count: job.validRows })}</p>
          <p>{fill(t("import.run.invalid"), { count: job.invalidRows })}</p>
          <div className="flex items-center gap-2">
            <Checkbox id="ack" checked={ack} onCheckedChange={(v) => setAck(v === true)} />
            <Label htmlFor="ack">{t("import.run.confirm")}</Label>
          </div>
          <div className="flex gap-2">
            <Button onClick={() => void run(false)} disabled={!ack || job.validRows === 0}>
              {t("import.run.start")}
            </Button>
            <Button variant="outline" onClick={() => void cancel()}>
              {t("import.run.cancel")}
            </Button>
          </div>
        </div>
      ) : null}
      {phase === "processing" ? (
        <p>{fill(t("import.run.importing"), { remaining: remaining ?? job?.validRows ?? 0 })}</p>
      ) : null}
      {phase === "done" && job ? (
        <div className="space-y-1">
          <p className="font-medium">{job.failedCount > 0 ? t("import.run.doneErrors") : t("import.run.done")}</p>
          <p>{fill(t("import.run.created"), { count: job.createdCount })}</p>
          {job.failedCount > 0 ? <p>{fill(t("import.run.failed"), { count: job.failedCount })}</p> : null}
        </div>
      ) : null}
      {error && phase !== "validating" ? (
        <Button variant="outline" onClick={() => (phase === "review" ? void validate() : void run(true))}>
          {t("import.run.retry")}
        </Button>
      ) : null}
    </div>
  )
}
