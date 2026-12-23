import { useCallback, useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"
import { apiErrorMessage, fill } from "@workspace/ui/lib/api-error"
import type { ImportJobDto, OpeningBalancesPreview } from "@avuny/contracts"

import {
  fetchOpeningBalancesPreview,
  postOpeningBalances,
  runValidation,
} from "./import-api"

type Phase = "validating" | "review" | "posting" | "done"

const today = () => new Date().toISOString().slice(0, 10)

/** Validate, show the totals and the balancing line, then post only after the phrase is typed. */
export function OpeningBalancesStep({
  orgId,
  jobId,
}: {
  orgId: string
  jobId: string
}) {
  const { t } = useTranslation("data-exchange")
  const o = (k: string, v?: Record<string, string | number>) =>
    fill(String(t(`import.openingBalances.${k}` as never)), v ?? {})
  const [phase, setPhase] = useState<Phase>("validating")
  const [job, setJob] = useState<ImportJobDto | null>(null)
  const [preview, setPreview] = useState<OpeningBalancesPreview | null>(null)
  const [date, setDate] = useState(today())
  const [phrase, setPhrase] = useState("")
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

  useEffect(() => {
    void (async () => {
      try {
        let cursor: number | undefined
        for (;;) {
          const r = await runValidation(orgId, jobId, cursor)
          if (!alive.current) return
          setJob(r.job)
          if (r.cursor === null) break
          cursor = r.cursor
        }
        setPreview(await fetchOpeningBalancesPreview(orgId, jobId))
        setPhase("review")
      } catch (e) {
        fail(e)
      }
    })()
  }, [orgId, jobId, fail])

  const post = async () => {
    setError(null)
    setPhase("posting")
    try {
      const r = await postOpeningBalances(orgId, jobId, {
        date,
        confirmation: phrase,
      })
      if (!alive.current) return
      setJob(r.job)
      setPhase("done")
    } catch (e) {
      setPhase("review")
      fail(e)
    }
  }

  const matches =
    preview !== null && phrase.trim() === preview.confirmationPhrase

  return (
    <div
      className="space-y-4"
      aria-busy={phase === "validating" || phase === "posting"}
    >
      <h2 className="text-lg font-medium">{o("title")}</h2>
      {error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {phase === "validating" ? (
        <p>{String(t("import.run.validating"))}</p>
      ) : null}
      {phase === "review" && preview ? (
        <div className="space-y-3">
          <p>{o("intro")}</p>
          <p>{o("rows", { count: preview.rowCount })}</p>
          <p>{o("debit", { amount: preview.totalDebit })}</p>
          <p>{o("credit", { amount: preview.totalCredit })}</p>
          <p>
            {preview.equitySide === "NONE"
              ? o("equityNone")
              : o(
                  preview.equitySide === "DEBIT"
                    ? "equityDebit"
                    : "equityCredit",
                  { amount: preview.equityAmount }
                )}
          </p>
          <p className="text-sm text-muted-foreground">{o("amountsNote")}</p>
          {job && job.invalidRows > 0 ? (
            <p>
              {fill(String(t("import.run.invalid")), {
                count: job.invalidRows,
              })}
            </p>
          ) : null}
          {preview.blockers.length > 0 ? (
            <Alert role="alert">
              <AlertDescription>
                <p className="font-medium">{o("blocked")}</p>
                <ul className="list-disc ps-5">
                  {preview.blockers.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="ob-date">{o("date")}</Label>
                <Input
                  id="ob-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ob-phrase">
                  {o("typePhrase", { phrase: preview.confirmationPhrase })}
                </Label>
                <Input
                  id="ob-phrase"
                  value={phrase}
                  autoComplete="off"
                  onChange={(e) => setPhrase(e.target.value)}
                />
              </div>
              <Button onClick={() => void post()} disabled={!matches || !date}>
                {o("post")}
              </Button>
            </div>
          )}
        </div>
      ) : null}
      {phase === "posting" ? (
        <p>{String(t("import.run.importing", { remaining: 0 } as never))}</p>
      ) : null}
      {phase === "done" ? <p className="font-medium">{o("posted")}</p> : null}
    </div>
  )
}
