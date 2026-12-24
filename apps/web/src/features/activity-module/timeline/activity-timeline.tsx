import { useCallback, useState } from "react"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { ConfirmDialog } from "@workspace/ui/blocks/data-table"

import {
  useActivityAbilities,
  useActivityListQuery,
  useDeleteActivityMutation,
  useMemberNames,
} from "../activity-api.js"
import { useActivityLabels } from "../lib/use-activity-labels.js"
import type {
  ActivityDto,
  ActivityListItemDto,
  ActivityParentKind,
} from "../types.js"
import { ActivityButton } from "../forms/activity-button.js"
import { ActivityDialog } from "../forms/activity-dialog.js"
import { CancelActivity } from "../forms/cancel-activity.js"
import { CompleteActivity } from "../forms/complete-activity.js"
import { ActivityTimelineView } from "./activity-timeline-view.js"

const TIMELINE_PAGE_SIZE = 100

type ActivityTimelineProps = {
  orgId: string
  parent: { kind: ActivityParentKind; id: string }
  /** The route decides where "create" lands; here it only refreshes the list. */
  onActivityChanged?: (activity: ActivityDto) => void
}

// Composition only: strings + API behavior wired into the pure view.
export function ActivityTimeline({
  orgId,
  parent,
  onActivityChanged,
}: ActivityTimelineProps) {
  const { t, i18n } = useTranslation("activity")
  const { activities, isLoading, error } = useActivityListQuery(orgId, {
    page: 1,
    pageSize: TIMELINE_PAGE_SIZE,
    leadId: parent.kind === "lead" ? parent.id : undefined,
    opportunityId: parent.kind === "opportunity" ? parent.id : undefined,
    search: "",
  })
  const abilities = useActivityAbilities(orgId)
  const { getMemberName } = useMemberNames(orgId)
  const { getTypeLabel, getStatusLabel } = useActivityLabels()
  const deleteMutation = useDeleteActivityMutation(orgId)

  const [activityToEdit, setActivityToEdit] =
    useState<ActivityListItemDto | null>(null)
  const [activityToComplete, setActivityToComplete] =
    useState<ActivityListItemDto | null>(null)
  const [activityToCancel, setActivityToCancel] =
    useState<ActivityListItemDto | null>(null)
  const [activityToDelete, setActivityToDelete] =
    useState<ActivityListItemDto | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const formatDate = useCallback(
    (iso: string) =>
      new Intl.DateTimeFormat(i18n.language, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(iso)),
    [i18n.language]
  )

  const getAssigneeName = useCallback(
    (assigneeId: string) =>
      getMemberName(assigneeId) ?? t("table.unknownAssignee"),
    [getMemberName, t]
  )

  const closeDeleteDialog = () => {
    setActivityToDelete(null)
    setDeleteError(null)
  }

  const handleDelete = async () => {
    if (!activityToDelete) return
    setDeleteError(null)
    try {
      await deleteMutation.mutateAsync({
        orgId,
        activityId: activityToDelete.id,
      })
      closeDeleteDialog()
    } catch (e) {
      setDeleteError(parseApiError(e).message || null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {abilities.canCreate ? (
        <div className="flex justify-end">
          <ActivityButton orgId={orgId} fixedParent={parent} />
        </div>
      ) : null}
      <ActivityTimelineView
        activities={activities}
        isLoading={isLoading}
        errorMessage={error ? parseApiError(error).message : null}
        copy={{
          title: t("timeline.title"),
          empty: t("timeline.empty"),
          dueLabel: t("timeline.due"),
          overdueLabel: t("timeline.overdue"),
          completedLabel: t("timeline.completed"),
          unknownAssignee: t("table.unknownAssignee"),
          completeLabel: t("actions.complete"),
          cancelLabel: t("actions.cancel"),
          editLabel: t("actions.edit"),
          deleteLabel: t("actions.delete"),
        }}
        getTypeLabel={getTypeLabel}
        getStatusLabel={getStatusLabel}
        getAssigneeName={getAssigneeName}
        formatDate={formatDate}
        canUpdate={abilities.canUpdate}
        canDelete={abilities.canDelete}
        canComplete={abilities.canComplete}
        onComplete={setActivityToComplete}
        onCancel={setActivityToCancel}
        onEdit={setActivityToEdit}
        onDelete={setActivityToDelete}
      />

      {activityToEdit ? (
        <ActivityDialog
          orgId={orgId}
          activityId={activityToEdit.id}
          open
          onOpenChange={(open) => {
            if (!open) setActivityToEdit(null)
          }}
          onSuccess={onActivityChanged}
        />
      ) : null}

      {activityToComplete ? (
        <CompleteActivity
          orgId={orgId}
          activity={activityToComplete}
          open
          onOpenChange={(open) => {
            if (!open) setActivityToComplete(null)
          }}
          onSuccess={onActivityChanged}
        />
      ) : null}

      {activityToCancel ? (
        <CancelActivity
          orgId={orgId}
          activity={activityToCancel}
          open
          onOpenChange={(open) => {
            if (!open) setActivityToCancel(null)
          }}
          onSuccess={onActivityChanged}
        />
      ) : null}

      <ConfirmDialog
        open={activityToDelete !== null}
        onOpenChange={(open) => {
          if (!open) closeDeleteDialog()
        }}
        title={t("delete.title")}
        description={
          deleteError ??
          t("delete.description", { name: activityToDelete?.title })
        }
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        isLoading={deleteMutation.isPending}
        onConfirm={handleDelete}
      />
    </div>
  )
}
