import { useEffect } from "react"
import { Link, useNavigate } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import { buttonVariants } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { cn } from "@workspace/ui/lib/utils"

import { ApiErrorState } from "@/components/query-error-state"

import { DashboardWidgetCard } from "@/features/dashboard-module"
import { parseDashboardSearch } from "@/features/dashboard-module/lib"

import {
  dashboardWidgetIdForHandler,
  widgetSizeSpan,
} from "../lib/mode-dashboard-widgets"
import type { WorkspaceWidget } from "../types"
import { defaultLandingMode } from "../lib/mode-route"
import { useModeWorkspace } from "../workspace-api"
import { useClearStaleSavedMode, useRequestedMode } from "./use-requested-mode"

type Props = {
  orgId: string
  /** The mode the client asks for. The server decides whether it is available. */
  mode?: string
  /**
   * Post-creation landing (#1917): arrive naming no mode, then route into
   * the server-selected default mode explicitly once the workspace answers,
   * so a new organization lands in its default mode with its sections
   * present instead of the modeless shell. Replace, so Back does not return
   * to the landing arrival.
   */
  landing?: boolean
}

/**
 * The mode-aware workspace (P5, #736): which modes this member can open, and what sits in the one
 * the server selected. Every list here came from the server already filtered by entitlement and
 * permission, so the screen never decides what a member may see.
 *
 * Widgets render as the mode's dashboard (#622 slice 3): the response lists them already
 * filtered by entitlement and permission and ordered by position, so they render in response
 * order with no client re-filter or re-sort. The response carries no widget data; each card
 * fetches through its widget endpoint, which authorizes its own read, so the layout is not a
 * data source. A handler this client does not know shows its label and description only.
 */
export function ModeWorkspacePage({ orgId, mode, landing = false }: Props) {
  const navigate = useNavigate()
  const { t } = useTranslation("workspace")
  // The route's `?mode=` is the URL request; without one the saved preference answers,
  // and without either the server default does (#622 slice 4). The URL is never rewritten
  // to name the saved mode: canonical-without-mode means "my saved/default mode".
  const requested = useRequestedMode(orgId, mode)
  const workspace = useModeWorkspace(orgId, requested.requested.mode, {
    enabled: requested.ready,
  })
  useClearStaleSavedMode(
    requested,
    workspace.isError ? undefined : workspace.data
  )
  const landingMode = defaultLandingMode(
    workspace.isError ? undefined : workspace.data,
    landing,
    mode
  )
  useEffect(() => {
    if (!landingMode) return
    void navigate({
      to: "/organization/$orgId/workspace",
      params: { orgId },
      search: { mode: landingMode },
      replace: true,
    })
  }, [landingMode, navigate, orgId])

  if (workspace.isPending)
    return (
      <div className="flex flex-col gap-4 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    )

  // A failed load is not an empty workspace (#1049). A refusal reads as a refusal, a
  // failure says the request failed and offers a retry, and neither may read as "there
  // is nothing here yet": a permission or wire problem must never look like an empty mode.
  if (workspace.isError || !workspace.data)
    return (
      <div className="p-6">
        <ApiErrorState
          error={workspace.error}
          onRetry={() => workspace.refetch()}
          testId="workspace-error"
        />
      </div>
    )

  const data = workspace.data
  const selected = data.availableModes.find(
    (entry) => entry.modeId === data.selectedModeId
  )

  return (
    <div className="flex flex-col gap-6 p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <nav
          className="flex flex-wrap items-center gap-2"
          aria-label={t("modes")}
        >
          {data.availableModes.map((entry) => {
            const active = entry.modeId === data.selectedModeId
            return (
              <Link
                key={entry.modeId}
                to="/organization/$orgId/workspace"
                params={{ orgId }}
                search={{ mode: entry.modeId }}
                onClick={() => requested.saveMode(entry.modeId)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  buttonVariants({
                    variant: active ? "default" : "outline",
                    size: "sm",
                  })
                )}
              >
                {entry.label}
              </Link>
            )
          })}
        </nav>
      </header>

      {data.fallbackApplied && selected ? (
        <p className="text-sm text-muted-foreground">
          {t("fallback", { mode: selected.label })}
        </p>
      ) : null}

      {selected && selected.sections.length > 0 ? (
        <div className="flex flex-col gap-5">
          {selected.sections.map((section) => (
            <section key={section.key} className="flex flex-col gap-2">
              <h2 className="text-sm font-medium text-muted-foreground">
                {section.label}
              </h2>
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {section.destinations.map((destination) => (
                  <li key={destination.key}>
                    {destination.locked ? (
                      // A locked destination is a signpost, not a page (#622 slice 1, mirroring
                      // the sidebar's locked suites): it shows the suite exists and which plan
                      // includes it, and it opens nothing.
                      <div
                        className="flex items-center justify-between rounded-md border border-dashed p-3 text-sm text-muted-foreground"
                        aria-disabled="true"
                        data-locked-module={destination.locked.module}
                      >
                        <span>{destination.label}</span>
                        <span className="text-xs">
                          {destination.locked.plan
                            ? t("lockedPlan").replace(
                                "{plan}",
                                destination.locked.plan
                              )
                            : t("locked")}
                        </span>
                      </div>
                    ) : (
                      <a
                        className="flex items-center justify-between rounded-md border p-3 text-sm hover:bg-accent"
                        href={`/organization/${orgId}${destination.route}`}
                      >
                        <span>{destination.label}</span>
                        <span
                          className="text-xs text-muted-foreground"
                          dir="ltr"
                        >
                          {destination.route}
                        </span>
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted-foreground">
          {t("widgetsTitle")}
        </h2>
        {data.widgets.length > 0 ? (
          <div
            className="grid grid-cols-12 gap-4"
            data-testid="mode-dashboard-grid"
          >
            {data.widgets.map((widget: WorkspaceWidget) => {
              const id = dashboardWidgetIdForHandler(widget.handler)
              return id ? (
                <DashboardWidgetCard
                  key={widget.key}
                  orgId={orgId}
                  id={id}
                  search={parseDashboardSearch({})}
                  className={widgetSizeSpan(widget.size)}
                />
              ) : (
                <div
                  key={widget.key}
                  className={cn(
                    "rounded-md border p-3",
                    widgetSizeSpan(widget.size)
                  )}
                >
                  <p className="text-sm font-medium">{widget.label}</p>
                  <p className="text-xs text-muted-foreground">
                    {widget.description}
                  </p>
                </div>
              )
            })}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{t("widgetsEmpty")}</p>
        )}
      </section>
    </div>
  )
}
