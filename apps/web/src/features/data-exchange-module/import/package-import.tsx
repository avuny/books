import { useState } from "react"
import { Link } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { ArrowRightIcon, CheckCheckIcon, LayersIcon } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { Input } from "@workspace/ui/components/input"
import { Checkbox } from "@workspace/ui/components/checkbox"
import { Label } from "@workspace/ui/components/label"
import { apiErrorMessage, fill, unwrap } from "@workspace/ui/lib/api-error"
import type { PackagePlanResponse } from "@avuny/contracts"

import { PageHeader } from "../page-header"
import { AXIOS_INSTANCE } from "@/mutator/axios-instance"
import { detectCsvSettings, parseCsvBytes, toPages } from "../parser"
import {
  advanceImportJob,
  beginImport,
  fetchImportAnalysis,
  fetchMappingSuggestion,
  runValidation,
  sendImportPage,
  startImportJob,
  storeMapping,
  useImportEntities,
} from "./import-api"
import {
  runPackageChain,
  type ChainApi,
  type ChainResult,
} from "./package-chain"

type Staged = { entity: string; jobId: string; rows: number }

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource)
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
}

async function openPackage(
  orgId: string,
  bytes: ArrayBuffer
): Promise<PackagePlanResponse> {
  const res = await AXIOS_INSTANCE.post(
    `/api/dataExchange/organizations/${orgId}/data-exchange/packages/open`,
    bytes,
    {
      headers: { "Content-Type": "application/zip" },
    }
  )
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
  const { entities } = useImportEntities(orgId)
  const [ack, setAck] = useState(false)
  const [chain, setChain] = useState<ChainResult[]>([])

  const chainApi: ChainApi = {
    analysis: (id) => fetchImportAnalysis(orgId, id),
    suggestion: (id) => fetchMappingSuggestion(orgId, id),
    saveMapping: (id, def) => storeMapping(orgId, id, def),
    validate: (id, cursor) => runValidation(orgId, id, cursor),
    begin: (id) => beginImport(orgId, id),
    advance: (id) => advanceImportJob(orgId, id),
    wait: (ms) => new Promise((r) => setTimeout(r, ms)),
  }

  const importAll = async () => {
    setError(null)
    setChain([])
    try {
      const result = await runPackageChain(
        chainApi,
        entities.map((e) => ({ key: e.key, fields: e.fields })),
        staged.map((s) => ({ entity: s.entity, jobId: s.jobId })),
        (entity, phase) =>
          setBusy(`${t(`package.phase.${phase}` as never)} ${entity}`)
      )
      setChain(result)
    } catch (e) {
      setError(apiErrorMessage(e, { fallback: t("import.genericError") }))
    } finally {
      setBusy(null)
    }
  }

  const chainText = (r: ChainResult): string => {
    if (r.status === "imported")
      return fill(t("package.chain.imported"), { count: r.rows })
    if (r.status === "not-reached") return t("package.chain.notReached")
    if (r.reason === "rows-rejected")
      return fill(t("package.chain.rowsRejected"), { count: r.invalid })
    return t(
      `package.chain.${r.reason === "mapping-needs-you" ? "mappingNeedsYou" : r.reason === "mapping-rejected" ? "mappingRejected" : r.reason === "nothing-valid" ? "nothingValid" : "error"}` as never
    )
  }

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
        if (
          !e.allowed ||
          e.csv === null ||
          done.some((s) => s.entity === e.entity)
        )
          continue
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
    <div className="flex max-w-4xl flex-col gap-6">
      <PageHeader title={t("package.title")} />
      <Card>
        <CardContent className="flex flex-col gap-2">
          <Label htmlFor="package-file">{t("package.file")}</Label>
          <Input
            id="package-file"
            type="file"
            accept=".zip"
            disabled={busy !== null}
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
          {busy ? (
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {busy}
            </p>
          ) : null}
        </CardContent>
      </Card>
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {plan ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <LayersIcon
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
                {t("package.order")}
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="p-2 text-start">{t("package.entity")}</th>
                    <th className="p-2 text-start">{t("package.rows")}</th>
                    <th className="p-2 text-start">{t("package.omitted")}</th>
                    <th className="p-2 text-start">
                      {t("package.missingRelations")}
                    </th>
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
                        <td className="p-2 tabular-nums">
                          {e.missingRelations}
                        </td>
                        <td className="p-2">
                          {!e.allowed ? (
                            t("package.notAllowed")
                          ) : s ? (
                            <Link
                              to="/organization/$orgId/data/import/history/$jobId"
                              params={{ orgId, jobId: s.jobId }}
                              className="underline"
                            >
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
              <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                <p className="text-xs text-muted-foreground">
                  {t("package.note")}
                </p>
                <Button
                  size="lg"
                  loading={busy !== null}
                  disabled={allowedCount === 0 || staged.length >= allowedCount}
                  onClick={() => void stage()}
                >
                  {busy !== null ? null : (
                    <ArrowRightIcon
                      className="rtl:rotate-180"
                      aria-hidden="true"
                    />
                  )}
                  {t("package.stage")}
                </Button>
              </div>
            </CardContent>
          </Card>
          {staged.length > 0 ? (
            <Card data-testid="package-chain">
              <CardHeader>
                <CardTitle>{t("package.chain.title")}</CardTitle>
                <CardDescription>{t("package.chain.explain")}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="package-chain-ack"
                    checked={ack}
                    onCheckedChange={(v) => setAck(v === true)}
                  />
                  <Label htmlFor="package-chain-ack">
                    {t("package.chain.ack")}
                  </Label>
                </div>
                <div>
                  <Button
                    size="lg"
                    loading={busy !== null}
                    disabled={!ack}
                    onClick={() => void importAll()}
                  >
                    {busy !== null ? null : (
                      <CheckCheckIcon aria-hidden="true" />
                    )}
                    {t("package.chain.run")}
                  </Button>
                </div>
                {chain.length > 0 ? (
                  <ul className="space-y-1 text-sm">
                    {chain.map((r) => (
                      <li key={r.jobId}>
                        <span className="font-medium">{r.entity}</span>:{" "}
                        {chainText(r)}
                        {r.status === "stopped" ? (
                          <>
                            {" "}
                            <Link
                              to="/organization/$orgId/data/import/history/$jobId"
                              params={{ orgId, jobId: r.jobId }}
                              className="underline"
                            >
                              {t("package.openJob")}
                            </Link>
                          </>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </CardContent>
            </Card>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
