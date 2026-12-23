import { useCallback, useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { ShieldCheckIcon } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import { apiErrorMessage, fill } from "@workspace/ui/lib/api-error"
import type { ReconciliationRun } from "@avuny/contracts"

import {
  fetchImportReconciliation,
  runImportReconciliation,
} from "./import-api"
import {
  hasTruncatedPassedLines,
  shortId,
  shouldAutoVerify,
  sortReconciliationLines,
} from "./reconciliation-model"

/**
 * Reconciliation of an opening stock import: the stored run, per item and warehouse, and a button to verify.
 * Read only: there is no reverse or delete action here, a mismatch is something to investigate.
 */
export function ReconciliationPanel({
  orgId,
  jobId,
  canVerify = true,
  autoVerify = false,
  createdCount = 0,
}: {
  orgId: string
  jobId: string
  canVerify?: boolean
  autoVerify?: boolean
  createdCount?: number
}) {
  const { t, i18n } = useTranslation("data-exchange")
  const language = i18n.resolvedLanguage ?? i18n.language
  const [run, setRun] = useState<ReconciliationRun | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const load = useCallback(async () => {
    try {
      const r = await fetchImportReconciliation(orgId, jobId)
      if (alive.current) setRun(r)
    } catch (e) {
      if (alive.current)
        setError(
          apiErrorMessage(e, { fallback: t("import.reconciliation.error") })
        )
    } finally {
      if (alive.current) setLoaded(true)
    }
  }, [orgId, jobId, t])

  useEffect(() => {
    void load()
  }, [load])

  const verify = async () => {
    setBusy(true)
    setError(null)
    try {
      const r = await runImportReconciliation(orgId, jobId)
      if (alive.current) setRun(r)
    } catch (e) {
      if (alive.current)
        setError(
          apiErrorMessage(e, { fallback: t("import.reconciliation.error") })
        )
    } finally {
      if (alive.current) setBusy(false)
    }
  }

  const tried = useRef(false)
  useEffect(() => {
    if (
      !shouldAutoVerify({
        autoVerify,
        loaded,
        hasRun: run !== null,
        canVerify,
        createdCount,
        alreadyTried: tried.current,
      })
    )
      return
    tried.current = true
    void verify()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoVerify, loaded, run, canVerify, createdCount])

  const k = (key: string, def?: string) =>
    String(
      t(
        `import.reconciliation.${key}` as never,
        { defaultValue: def ?? key } as never
      )
    )

  return (
    <section
      className="space-y-3 rounded-lg border bg-card p-4"
      aria-label={k("title")}
      aria-busy={busy}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-medium">{k("title")}</h3>
        {canVerify ? (
          <Button
            variant="outline"
            loading={busy}
            onClick={() => void verify()}
          >
            {busy ? null : <ShieldCheckIcon aria-hidden="true" />}
            {busy ? k("verifying") : k("verify")}
          </Button>
        ) : null}
      </div>
      <p className="text-sm text-muted-foreground">{k("intro")}</p>
      {run && run.status !== "PASSED" ? (
        <Alert role="status">
          <AlertDescription>
            {k(
              `warnings.${run.status === "MISMATCH" ? "RECONCILIATION_MISMATCH" : "RECONCILIATION_NOT_VERIFIED"}`
            )}
          </AlertDescription>
        </Alert>
      ) : null}
      {error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {loaded && !run ? (
        <p className="text-sm">{canVerify ? k("notRun") : k("expired")}</p>
      ) : null}
      {run ? (
        <div className="space-y-2">
          <p className="font-medium">{k(`states.${run.status}`)}</p>
          <p className="text-sm">
            {fill(k("checkedAt"), {
              at: new Date(run.checkedAt).toLocaleString(language),
            })}
          </p>
          <p className="text-sm">
            {fill(k("counts"), {
              passed: run.passedCount,
              mismatch: run.mismatchCount,
              notVerified: run.notVerifiedCount,
            })}
          </p>
          {hasTruncatedPassedLines(run) ? (
            <p className="text-sm text-muted-foreground">{k("truncated")}</p>
          ) : null}
          {run.lines.length === 0 ? (
            <p className="text-sm">{k("noLines")}</p>
          ) : (
            <div className="overflow-x-auto rounded border">
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    {[
                      "state",
                      "row",
                      "item",
                      "warehouse",
                      "check",
                      "expected",
                      "posted",
                      "reason",
                    ].map((c) => (
                      <th key={c} className="p-2 text-start">
                        {k(`cols.${c}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sortReconciliationLines(run.lines).map((l) => (
                    <tr key={l.id} className="border-t">
                      <td className="p-2">{k(`states.${l.state}`)}</td>
                      <td className="p-2">{l.rowNo ?? ""}</td>
                      <td className="p-2" title={l.itemId ?? undefined}>
                        {l.itemName ?? shortId(l.itemId)}
                      </td>
                      <td className="p-2" title={l.warehouseId ?? undefined}>
                        {l.warehouseName ?? shortId(l.warehouseId)}
                      </td>
                      <td className="p-2">{k(`checks.${l.check}`)}</td>
                      <td className="p-2">{l.expected ?? ""}</td>
                      <td className="p-2">{l.posted ?? ""}</td>
                      <td className="p-2">
                        {l.reason ? k(`reasons.${l.reason}`, l.reason) : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}
    </section>
  )
}
