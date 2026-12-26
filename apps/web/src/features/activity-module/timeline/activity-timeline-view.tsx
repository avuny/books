import { Check, Pencil, Trash2, X } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"

import { ActivityStatusBadge } from "../components/activity-status-badge.js"
import { ActivityTypeIcon } from "../components/activity-type-icon.js"
import { isActivityOverdue } from "../lib/follow-ups.js"
import type {
  ActivityListItemDto,
  ActivityStatus,
  ActivityType,
} from "../types.js"

export type ActivityTimelineViewCopy = {
  title: string
  empty: string
  dueLabel: string
  overdueLabel: string
  completedLabel: string
  unknownAssignee: string
  completeLabel: string
  cancelLabel: string
  editLabel: string
  deleteLabel: string
}

export interface ActivityTimelineViewProps {
  activities: ActivityListItemDto[]
  isLoading: boolean
  /** Already localized. Shown instead of the timeline when loading failed. */
  errorMessage?: string | null
  copy: ActivityTimelineViewCopy
  getTypeLabel: (type: ActivityType) => string
  getStatusLabel: (status: ActivityStatus) => string
  getAssigneeName: (assigneeId: string) => string
  /** Already formatted for the current locale. */
  formatDate: (iso: string) => string
  canUpdate: boolean
  canDelete: boolean
  canComplete: boolean
  onComplete?: (activity: ActivityListItemDto) => void
  onCancel?: (activity: ActivityListItemDto) => void
  onEdit?: (activity: ActivityListItemDto) => void
  onDelete?: (activity: ActivityListItemDto) => void
}

// UI only: no i18n, API, auth or navigation knowledge.
export function ActivityTimelineView({
  activities,
  isLoading,
  errorMessage,
  copy,
  getTypeLabel,
  getStatusLabel,
  getAssigneeName,
  formatDate,
  canUpdate,
  canDelete,
  canComplete,
  onComplete,
  onCancel,
  onEdit,
  onDelete,
}: ActivityTimelineViewProps) {
  return (
    <section aria-label={copy.title} className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold text-foreground">{copy.title}</h2>

      {isLoading ? (
        <div className="grid gap-4" aria-busy>
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : errorMessage ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage}
        </p>
      ) : activities.length === 0 ? (
        <p className="text-sm text-muted-foreground">{copy.empty}</p>
      ) : (
        <ol className="flex flex-col gap-4">
          {activities.map((activity) => {
            const overdue = isActivityOverdue(activity)
            const dateLabel =
              activity.status === "COMPLETED" && activity.completedAt
                ? `${copy.completedLabel} · ${formatDate(activity.completedAt)}`
                : activity.dueAt
                  ? `${copy.dueLabel} · ${formatDate(activity.dueAt)}`
                  : null
            return (
              <li
                key={activity.id}
                className="flex gap-3 rounded-lg border border-border bg-card p-4"
              >
                <span
                  className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
                  aria-hidden
                >
                  <ActivityTypeIcon type={activity.type} />
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-foreground">
                      {activity.title}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {getTypeLabel(activity.type)}
                    </span>
                    <ActivityStatusBadge
                      status={activity.status}
                      label={getStatusLabel(activity.status)}
                    />
                    {overdue ? (
                      <span className="text-xs font-medium text-destructive">
                        {copy.overdueLabel}
                      </span>
                    ) : null}
                  </div>
                  {activity.body ? (
                    <p className="text-sm whitespace-pre-wrap text-muted-foreground">
                      {activity.body}
                    </p>
                  ) : null}
                  {activity.outcome ? (
                    <p className="text-sm text-foreground">
                      {activity.outcome}
                    </p>
                  ) : null}
                  <p className="text-xs text-muted-foreground">
                    {getAssigneeName(activity.assigneeId)}
                    {dateLabel ? ` · ${dateLabel}` : ""}
                  </p>
                  {activity.status === "OPEN" ? (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {activity.type === "TASK" && canComplete ? (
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
                      {activity.type === "TASK" && canComplete ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => onCancel?.(activity)}
                        >
                          <X className="size-4" aria-hidden />
                          {copy.cancelLabel}
                        </Button>
                      ) : null}
                      {canUpdate ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => onEdit?.(activity)}
                        >
                          <Pencil className="size-4" aria-hidden />
                          {copy.editLabel}
                        </Button>
                      ) : null}
                      {canDelete ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => onDelete?.(activity)}
                        >
                          <Trash2 className="size-4" aria-hidden />
                          {copy.deleteLabel}
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
