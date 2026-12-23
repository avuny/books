import type { ReactNode } from "react"
import { Check } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"

import type { FollowUpBucket } from "../lib/follow-ups.js"
import { isActivityOverdue } from "../lib/follow-ups.js"
import type {
  ActivityListItemDto,
  ActivityParentKind,
  FollowUpGroup,
} from "../types.js"

export type FollowUpsViewCopy = {
  title: string
  description: string
  emptyTitle: string
  emptyDescription: string
  overdueLabel: string
  unknownParent: string
  unknownAssignee: string
  completeLabel: string
}

export interface FollowUpsViewProps {
  groups: FollowUpBucket[]
  isLoading: boolean
  /** Already localized. Shown instead of the list when loading failed. */
  errorMessage?: string | null
  copy: FollowUpsViewCopy
  getGroupLabel: (group: FollowUpGroup) => string
  getAssigneeName: (assigneeId: string) => string
  /** Parent display name + kind, or null when the parent is not in the loaded page. */
  getParent: (
    activity: ActivityListItemDto
  ) => { name: string; kind: ActivityParentKind } | null
  /** Already formatted for the current locale. */
  formatDate: (iso: string) => string
  canComplete: boolean
  onComplete?: (activity: ActivityListItemDto) => void
  onViewParent?: (activity: ActivityListItemDto) => void
  /** Usually <ActivityButton />; omit when the user can't create. */
  createAction?: ReactNode
}

// UI only: no i18n, API, auth or navigation knowledge.
export function FollowUpsView({
  groups,
  isLoading,
  errorMessage,
  copy,
  getGroupLabel,
  getAssigneeName,
  getParent,
  formatDate,
  canComplete,
  onComplete,
  onViewParent,
  createAction,
}: FollowUpsViewProps) {
  const total = groups.reduce((sum, group) => sum + group.items.length, 0)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-foreground">
            {copy.title}
          </h1>
          <p className="text-sm text-muted-foreground">{copy.description}</p>
        </div>
        {createAction}
      </div>

      {isLoading ? (
        <div className="grid gap-4" aria-busy>
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : errorMessage ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage}
        </p>
      ) : total === 0 ? (
        <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
          <p className="text-sm font-medium text-foreground">
            {copy.emptyTitle}
          </p>
          <p className="text-sm text-muted-foreground">
            {copy.emptyDescription}
          </p>
        </div>
      ) : (
        groups.map(({ group, items }) => (
          <section
            key={group}
            aria-label={getGroupLabel(group)}
            className="flex flex-col gap-2"
          >
            <h2 className="text-sm font-semibold text-foreground">
              {getGroupLabel(group)} · {items.length}
            </h2>
            <ol className="flex flex-col gap-2">
              {items.map((activity) => {
                const parent = getParent(activity)
                const overdue = isActivityOverdue(activity)
                return (
                  <li
                    key={activity.id}
                    className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-border bg-card p-4"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-foreground">
                          {activity.title}
                        </span>
                        {overdue ? (
                          <span className="text-xs font-medium text-destructive">
                            {copy.overdueLabel}
                          </span>
                        ) : null}
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {parent ? (
                          <button
                            type="button"
                            className="text-foreground underline-offset-4 hover:underline"
                            onClick={() => onViewParent?.(activity)}
                          >
                            {parent.name}
                          </button>
                        ) : (
                          copy.unknownParent
                        )}
                        {` · ${getAssigneeName(activity.assigneeId)}`}
                        {activity.dueAt
                          ? ` · ${formatDate(activity.dueAt)}`
                          : ""}
                      </p>
                    </div>
                    {canComplete ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onComplete?.(activity)}
                      >
                        <Check className="size-4" aria-hidden />
                        {copy.completeLabel}
                      </Button>
                    ) : null}
                  </li>
                )
              })}
            </ol>
          </section>
        ))
      )}
    </div>
  )
}
