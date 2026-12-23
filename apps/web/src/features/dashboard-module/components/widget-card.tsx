import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"
import type { DashboardWidgetId } from "@avuny/contracts/dashboard"
import type { z } from "@avuny/zod"

import { useDashboardWidget } from "../dashboard-api"
import { parseWith, widgetRangeInput, type DashboardSearch } from "../lib"

/** The shared look: soft rounded surface, ring, light depth, readable in both themes. */
export const CARD_CLASS =
  "rounded-2xl bg-card p-5 text-card-foreground shadow-sm ring-1 ring-foreground/10 dark:bg-gradient-to-b dark:from-card dark:to-card/80 dark:shadow-black/30"

export const ltr = (v: string) => `\u2066${v}\u2069`

type ShellProps = {
  testId: string
  title: string
  icon?: ReactNode
  action?: ReactNode
  className?: string
  children: ReactNode
  state?: "loading" | "ready" | "error"
}

export function WidgetShell({
  testId,
  title,
  icon,
  action,
  className = "",
  children,
  state = "ready",
}: ShellProps) {
  return (
    <section
      data-testid={testId}
      data-state={state}
      className={`${CARD_CLASS} flex flex-col gap-4 ${className}`}
    >
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          {icon && (
            <span
              className="flex size-8 items-center justify-center rounded-full bg-muted text-foreground"
              aria-hidden
            >
              {icon}
            </span>
          )}
          <h2>{title}</h2>
        </div>
        {action}
      </header>
      {children}
    </section>
  )
}

type Props<T> = {
  orgId: string
  id: DashboardWidgetId
  search: DashboardSearch
  schema: z.ZodType<T>
  icon?: ReactNode
  className?: string
  children: (data: T) => ReactNode
  /** Rendered in the header, next to the title. */
  action?: (data: T) => ReactNode
}

/** Fetches one widget and shows loading, error (with retry) or the parsed data. Malformed data is an error, never zero. */
export function WidgetCard<T>({
  orgId,
  id,
  search,
  schema,
  icon,
  className,
  children,
  action,
}: Props<T>) {
  const { t } = useTranslation("dashboard")
  const q = useDashboardWidget(orgId, id, widgetRangeInput(search))
  const data = q.data ? parseWith(schema, q.data.data) : null
  const title = t(`widgets.${id}`)
  const state = q.isLoading ? "loading" : data ? "ready" : "error"

  return (
    <WidgetShell
      testId={`widget-${id}`}
      title={title}
      icon={icon}
      className={className}
      state={state}
      action={data && action ? action(data) : undefined}
    >
      {q.isLoading ? (
        <div className="flex flex-col gap-2" aria-label={t("ui.loading")}>
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : !data ? (
        <div role="alert" className="flex flex-col items-start gap-2">
          <p className="text-sm text-muted-foreground">{t("ui.error")}</p>
          <Button size="sm" variant="outline" onClick={() => void q.refetch()}>
            {t("ui.retry")}
          </Button>
        </div>
      ) : (
        children(data)
      )}
    </WidgetShell>
  )
}
