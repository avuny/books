import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"
import { Spinner } from "@workspace/ui/components/spinner"

import {
  getPlatformListJobRunsQueryKey,
  getPlatformListJobsQueryKey,
  usePlatformListJobRuns,
  usePlatformListJobs,
  usePlatformRunJobNow,
  usePlatformUpdateJob,
} from "@/api"
import { useCurrentAdmin } from "@/features/platform-auth-module"

interface Job {
  key: string
  description: string
  enabled: boolean
  schedule: string
  defaultSchedule: string
  params: Record<string, unknown>
  lastRunAt: string | null
  nextRunAt: string | null
  lastStatus: "running" | "succeeded" | "failed" | null
}

interface Run {
  id: string
  startedAt: string
  status: "running" | "succeeded" | "failed"
  processedCount: number
  error: string | null
  triggeredBy: "cron" | "admin"
}

const when = (v: string | null, never: string) =>
  v ? new Date(v).toLocaleString() : never

function History({ jobKey }: { jobKey: string }) {
  const { t } = useTranslation("platform-admin")
  const q = usePlatformListJobRuns(jobKey)
  if (q.isPending) return <Spinner className="size-4" />
  const runs = (q.data?.data.items ?? []) as Run[]
  if (runs.length === 0)
    return <p className="text-xs text-muted-foreground">{t("jobs.noRuns")}</p>
  return (
    <ul className="space-y-1 text-xs">
      {runs.map((r) => (
        <li key={r.id} className="flex flex-wrap gap-2">
          <span>{new Date(r.startedAt).toLocaleString()}</span>
          <Badge variant={r.status === "failed" ? "destructive" : "outline"}>
            {t(`jobs.status.${r.status}`)}
          </Badge>
          <span>{t(`jobs.by.${r.triggeredBy}`)}</span>
          <span>
            {t("jobs.processed")}: {r.processedCount}
          </span>
          {r.error && <span className="text-destructive">{r.error}</span>}
        </li>
      ))}
    </ul>
  )
}

function JobRow({
  job,
  canEdit,
  canRun,
  onSaved,
  onError,
}: {
  job: Job
  canEdit: boolean
  canRun: boolean
  onSaved: (msg: string, key: string) => void
  onError: (msg: string) => void
}) {
  const { t } = useTranslation("platform-admin")
  const update = usePlatformUpdateJob()
  const run = usePlatformRunJobNow()
  const [schedule, setSchedule] = useState(job.schedule)
  const [params, setParams] = useState(JSON.stringify(job.params))
  const [showHistory, setShowHistory] = useState(false)

  const save = async (patch: Record<string, unknown>) => {
    try {
      await update.mutateAsync({ jobKey: job.key, data: patch })
      onSaved(t("jobs.saved"), job.key)
    } catch (e) {
      onError(parseApiError(e).message || t("auth.signIn.genericError"))
    }
  }
  const saveAll = () => {
    let parsed: unknown
    try {
      parsed = JSON.parse(params)
    } catch {
      return onError(t("jobs.badJson"))
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return onError(t("jobs.badJson"))
    void save({ schedule, params: parsed })
  }
  const runNow = async () => {
    try {
      await run.mutateAsync({ jobKey: job.key })
      onSaved(t("jobs.ran"), job.key)
    } catch (e) {
      onError(parseApiError(e).message || t("auth.signIn.genericError"))
    }
  }

  return (
    <div className="space-y-3 rounded-md border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-sm font-medium">{job.key}</span>
        <Badge variant={job.enabled ? "secondary" : "outline"}>
          {job.enabled ? t("jobs.enabled") : t("jobs.disabled")}
        </Badge>
        {job.lastStatus && (
          <Badge
            variant={job.lastStatus === "failed" ? "destructive" : "outline"}
          >
            {t(`jobs.status.${job.lastStatus}`)}
          </Badge>
        )}
      </div>
      <p className="text-sm text-muted-foreground">{job.description}</p>
      <p className="text-xs text-muted-foreground">
        {t("jobs.lastRun")}: {when(job.lastRunAt, t("jobs.never"))} |{" "}
        {t("jobs.nextRun")}: {when(job.nextRunAt, t("jobs.never"))}
      </p>
      {canEdit && (
        <div className="grid max-w-2xl gap-2 sm:grid-cols-2">
          <div>
            <Label>{t("jobs.schedule")}</Label>
            <Input
              value={schedule}
              onChange={(e) => setSchedule(e.target.value)}
              className="font-mono"
            />
          </div>
          <div>
            <Label>{t("jobs.params")}</Label>
            <Input
              value={params}
              onChange={(e) => setParams(e.target.value)}
              className="font-mono"
            />
          </div>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {canEdit && (
          <>
            <Button
              size="sm"
              disabled={update.isPending || !schedule.trim()}
              onClick={saveAll}
            >
              {t("jobs.save")}
            </Button>
            <Button
              size="sm"
              variant={job.enabled ? "destructive" : "outline"}
              disabled={update.isPending}
              onClick={() => save({ enabled: !job.enabled })}
            >
              {job.enabled ? t("jobs.disable") : t("jobs.enable")}
            </Button>
          </>
        )}
        {canRun && (
          <Button
            size="sm"
            variant="outline"
            disabled={run.isPending}
            onClick={runNow}
          >
            {t("jobs.runNow")}
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setShowHistory((v) => !v)}
        >
          {showHistory ? t("jobs.hideHistory") : t("jobs.history")}
        </Button>
      </div>
      {showHistory && <History jobKey={job.key} />}
    </div>
  )
}

/** Scheduled jobs: enable, schedule, parameters, run now, history (A6-04). */
export function Jobs() {
  const { t } = useTranslation("platform-admin")
  const queryClient = useQueryClient()
  const { hasPermission } = useCurrentAdmin()
  const canEdit = hasPermission("update:platform-job")
  const canRun = hasPermission("run:platform-job")
  const query = usePlatformListJobs()
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const saved = (m: string, key: string) => {
    setError(null)
    setMessage(m)
    void queryClient.invalidateQueries({
      queryKey: getPlatformListJobsQueryKey(),
    })
    void queryClient.invalidateQueries({
      queryKey: getPlatformListJobRunsQueryKey(key),
    })
  }
  const failed = (m: string) => {
    setMessage(null)
    setError(m)
  }

  if (query.isPending) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner className="size-4" />
        {t("shell.loading")}
      </div>
    )
  }
  const items = (query.data?.data.items ?? []) as Job[]

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-foreground">
          {t("jobs.title")}
        </h1>
        <p className="text-sm text-muted-foreground">{t("jobs.description")}</p>
      </div>
      {message && (
        <Alert>
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      )}
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {items.length === 0 && (
        <p className="text-sm text-muted-foreground">{t("jobs.none")}</p>
      )}
      {items.map((j) => (
        <JobRow
          key={j.key}
          job={j}
          canEdit={canEdit}
          canRun={canRun}
          onSaved={saved}
          onError={failed}
        />
      ))}
    </div>
  )
}
