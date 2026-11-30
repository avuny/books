import { useState } from "react"
import { Link } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"
import { apiErrorMessage, unwrap } from "@workspace/ui/lib/api-error"
import type { PackagePlanResponse } from "@avuny/contracts"

import { AXIOS_INSTANCE } from "@/mutator/axios-instance"
import { detectCsvSettings, parseCsvBytes, toPages } from "../parser"
import { sendImportPage, startImportJob } from "./import-api"

type Staged = { entity: string; jobId: string; rows: number }

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("")
}

async function openPackage(orgId: string, bytes: ArrayBuffer): Promise<PackagePlanResponse> {
  const res = await AXIOS_INSTANCE.post(`/api/dataExchange/organizations/${orgId}/data-exchange/packages/open`, bytes, {
    headers: { "Content-Type": "application/zip" },
  })
  return unwrap<PackagePlanResponse>(res.data)
}

/**
 * Migration package import. The server checks the ZIP and manifest and returns the plan. Each file the
 * caller may import is staged as its own import job, in dependency order. Mapping, validation and the
 * run stay per entity on the normal screens, so nothing is written until the user starts each job.
 */
export function PackageImport({ orgId }: { orgId: string }) {
  const { t } = useTranslation("data-exchange")
  const [plan, setPlan] = useState<PackagePlanResponse | null>(null)
  const [staged, setStaged] = useState<Staged[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    setStaged([])
    setPlan(null)
    setBusy(t("package.opening"))
    try {
      setPlan(await openPackage(orgId, await file.arrayBuffer()))
    } catch (e) {
      setError(apiErrorMessage(e, { fallback: t("package.openFailed") }))
    } finally {
      setBusy(null)
    }
  }

  const stage = async () => {
    if (!plan) return
    setError(null)
    const done: Staged[] = [...staged]
    try {
      for (const e of plan.entities) {
        if (!e.allowed || e.csv === null || done.some((s) => s.entity === e.entity)) continue
        setBusy(`${t("package.staging")} ${e.entity}`)
        const bytes = new TextEncoder().encode(e.csv)
        const parsed = parseCsvBytes(bytes, detectCsvSettings(bytes))
        const job = await startImportJob(orgId, {
          entity: e.entity,
          fileName: `${e.entity}.csv`,
          fileSize: bytes.length,
          fileSha256: await sha256Hex(bytes),
          parseSettings: parsed.settings,
          sourceSystem: "generic",
        })
        const pages = toPages(parsed.rows)
        for (const [i, page] of pages.entries()) {
          await sendImportPage(orgId, job.id, {
            headers: i === 0 ? parsed.headers : undefined,
            rows: page.rows,
            startRowNo: page.startRowNo,
            done: i === pages.length - 1,
          })
        }
        done.push({ entity: e.entity, jobId: job.id, rows: parsed.rows.length })
        setStaged([...done])
      }
    } catch (e) {
      setError(apiErrorMessage(e, { fallback: t("package.stageFailed") }))
    } finally {
      setBusy(null)
    }
  }

  const allowedCount = plan?.entities.filter((e) => e.allowed).length ?? 0
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">{t("package.title")}</h1>
      <div className="space-y-2">
        <Label htmlFor="package-file">{t("package.file")}</Label>
        <Input id="package-file" type="file" accept=".zip" disabled={busy !== null} onChange={(e) => void onFile(e.target.files?.[0])} />
      </div>
      {busy ? <p className="text-muted-foreground text-sm">{busy}</p> : null}
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {plan ? (
        <>
          <p className="text-sm">{t("package.order")}</p>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b">
                <th className="p-2 text-start">{t("package.entity")}</th>
                <th className="p-2 text-start">{t("package.rows")}</th>
                <th className="p-2 text-start">{t("package.omitted")}</th>
                <th className="p-2 text-start">{t("package.missingRelations")}</th>
                <th className="p-2 text-start">{t("package.status")}</th>
              </tr>
            </thead>
            <tbody>
              {plan.entities.map((e) => {
                const s = staged.find((x) => x.entity === e.entity)
                return (
                  <tr key={e.entity} className="border-b">
                    <td className="p-2">{e.entity}</td>
                    <td className="p-2 tabular-nums">{e.rowCount}</td>
                    <td className="p-2 tabular-nums">{e.omittedCount}</td>
                    <td className="p-2 tabular-nums">{e.missingRelations}</td>
                    <td className="p-2">
                      {!e.allowed ? (
                        t("package.notAllowed")
                      ) : s ? (
                        <Link to="/organization/$orgId/data/import/history/$jobId" params={{ orgId, jobId: s.jobId }} className="underline">
                          {t("package.openJob")}
                        </Link>
                      ) : (
                        t("package.ready")
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <Button onClick={() => void stage()} disabled={busy !== null || allowedCount === 0 || staged.length >= allowedCount}>
            {t("package.stage")}
          </Button>
          <p className="text-muted-foreground text-xs">{t("package.note")}</p>
        </>
      ) : null}
    </div>
  )
}
