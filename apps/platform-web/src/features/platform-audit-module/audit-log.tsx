import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Spinner } from "@workspace/ui/components/spinner"

import { usePlatformListAudit } from "@/api"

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

/** Newest first. Older pages are reached with a time cursor; a stack lets you step back. */
export function AuditLog() {
  const { t } = useTranslation("platform-admin")
  const [resource, setResource] = useState("")
  const [action, setAction] = useState("")
  const [cursors, setCursors] = useState<string[]>([])
  const before = cursors[cursors.length - 1]
  const query = usePlatformListAudit({
    ...(resource.trim() ? { resource: resource.trim() } : {}),
    ...(action.trim() ? { action: action.trim() } : {}),
    ...(before ? { before } : {}),
    limit: 50,
  })
  const items = (query.data?.data.items ?? []) as AuditItem[]
  const next = query.data?.data.nextBefore ?? null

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
      </div>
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
