import { Link } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import { buttonVariants } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { cn } from "@workspace/ui/lib/utils"

import { ApiErrorState } from "@/components/query-error-state"

import { useModeWorkspace } from "../workspace-api"

type Props = {
  orgId: string
  /** The mode the client asks for. The server decides whether it is available. */
  mode?: string
}

/**
 * The mode-aware workspace (P5, #736): which modes this member can open, and what sits in the one
 * the server selected. Every list here came from the server already filtered by entitlement and
 * permission, so the screen never decides what a member may see.
 *
 * Widgets are listed by label and size only. The response deliberately carries no widget data, and
 * each widget endpoint authorizes its own read, so the layout is not a data source.
 */
export function ModeWorkspacePage({ orgId, mode }: Props) {
  const { t } = useTranslation("workspace")
  const workspace = useModeWorkspace(orgId, mode)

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

      {data.widgets.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-muted-foreground">
            {t("widgetsTitle")}
          </h2>
          <p className="text-xs text-muted-foreground">{t("widgetsPending")}</p>
          <ul className="flex flex-wrap gap-2">
            {data.widgets.map((widget) => (
              <li
                key={widget.key}
                title={widget.description}
                className="rounded-md border px-2 py-1 text-xs text-muted-foreground"
              >
                {widget.label}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
