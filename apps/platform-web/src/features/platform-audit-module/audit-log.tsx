import { useState } from "react"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Spinner } from "@workspace/ui/components/spinner"

import { platformExportAudit, usePlatformListAudit } from "@/api"

type AuditItem = {
  id: string
  occurredAt: string
  adminEmail: string | null
  action: string
  resource: string
  resourceId: string | null
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
  ipAddress: string | null
}

/**
 * The date pickers are whole local days, converted here: a bound typed as 2026-12-01 means the
 * admin's own midnight, not UTC's, because that is the day the list shows them.
 */
const dayStart = (date: string) => new Date(`${date}T00:00:00`).toISOString()
const dayEnd = (date: string) => new Date(`${date}T23:59:59.999`).toISOString()

/** Newest first. Older pages are reached with a time cursor; a stack lets you step back. */
export function AuditLog() {
  const { t } = useTranslation("platform-admin")
  const [resource, setResource] = useState("")
  const [action, setAction] = useState("")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const [cursors, setCursors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const before = cursors[cursors.length - 1]
  const filters = {
    ...(resource.trim() ? { resource: resource.trim() } : {}),
    ...(action.trim() ? { action: action.trim() } : {}),
    ...(from ? { from: dayStart(from) } : {}),
    ...(to ? { to: dayEnd(to) } : {}),
  }
  const query = usePlatformListAudit({
    ...filters,
    ...(before ? { before } : {}),
    limit: 50,
  })
  const items = (query.data?.data.items ?? []) as AuditItem[]
  const next = query.data?.data.nextBefore ?? null

  const download = async () => {
    setError(null)
    setBusy(true)
    try {
      const res = await platformExportAudit(filters)
      const file = res.data
      const url = URL.createObjectURL(
        new Blob([file.content], { type: file.contentType })
      )
      const a = document.createElement("a")
      a.href = url
      a.download = file.fileName
      a.click()
      URL.revokeObjectURL(url)
    } catch (e) {
      setError(parseApiError(e).message || t("auth.signIn.genericError"))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-foreground">
          {t("audit.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("audit.description")}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Input
          className="w-48"
          placeholder={t("audit.resource")}
          value={resource}
          onChange={(e) => {
            setCursors([])
            setResource(e.target.value)
          }}
        />
        <Input
          className="w-48"
          placeholder={t("audit.action")}
          value={action}
          onChange={(e) => {
            setCursors([])
            setAction(e.target.value)
          }}
        />
        <Input
          className="w-40"
          type="date"
          aria-label={t("audit.from")}
          value={from}
          max={to || undefined}
          onChange={(e) => {
            setCursors([])
            setFrom(e.target.value)
          }}
        />
        <Input
          className="w-40"
          type="date"
          aria-label={t("audit.to")}
          value={to}
          min={from || undefined}
          onChange={(e) => {
            setCursors([])
            setTo(e.target.value)
          }}
        />
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => void download()}
        >
          {busy ? t("audit.exporting") : t("audit.export")}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{t("audit.exportNote")}</p>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {query.isLoading && <Spinner />}
      {!query.isLoading && items.length === 0 && (
        <p className="text-sm text-muted-foreground">{t("audit.none")}</p>
      )}
      <ul className="space-y-2">
        {items.map((e) => (
          <li key={e.id} className="rounded-md border p-3 text-sm">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <span className="font-medium text-foreground">
                {e.resource}.{e.action}
              </span>
              <span className="text-muted-foreground">
                {new Date(e.occurredAt).toLocaleString()}
              </span>
              <span className="text-muted-foreground">
                {e.adminEmail ?? t("audit.system")}
              </span>
              {e.ipAddress && (
                <span className="text-muted-foreground">{e.ipAddress}</span>
              )}
            </div>
            {e.resourceId && (
              <div className="text-xs text-muted-foreground">
                {e.resourceId}
              </div>
            )}
            {(e.before || e.after) && (
              <details className="mt-1">
                <summary className="cursor-pointer text-xs text-muted-foreground">
                  {t("audit.details")}
                </summary>
                <pre className="mt-1 overflow-x-auto text-xs">
                  {JSON.stringify(
                    { before: e.before, after: e.after },
                    null,
                    2
                  )}
                </pre>
              </details>
            )}
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={cursors.length === 0}
          onClick={() => setCursors((c) => c.slice(0, -1))}
        >
          {t("audit.newer")}
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={!next}
          onClick={() => next && setCursors((c) => [...c, next])}
        >
          {t("audit.older")}
        </Button>
      </div>
    </div>
  )
}
