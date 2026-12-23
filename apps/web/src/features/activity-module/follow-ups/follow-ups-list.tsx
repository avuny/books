import { useCallback, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useActivityAbilities,
  useActivityListQuery,
  useLeadNames,
  useMemberNames,
  useOpportunityNames,
} from "../activity-api.js"
import { groupFollowUps } from "../lib/follow-ups.js"
import type { ActivityListItemDto, ActivityParentKind } from "../types.js"
import { ActivityButton } from "../forms/activity-button.js"
import { CompleteActivity } from "../forms/complete-activity.js"
import { FollowUpsView } from "./follow-ups-view.js"

const FOLLOW_UPS_PAGE_SIZE = 100

type FollowUpsProps = {
  orgId: string
  /** The route decides how to navigate to the parent record. */
  onViewLead?: (leadId: string) => void
  onViewOpportunity?: (opportunityId: string) => void
}

// Composition only: strings + API behavior wired into the pure view.
// Completing a TASK happens in place and never navigates away (ACT-R3).
export function FollowUps({
  orgId,
  onViewLead,
  onViewOpportunity,
}: FollowUpsProps) {
  const { t, i18n } = useTranslation("activity")
  const { activities, isLoading, error } = useActivityListQuery(orgId, {
    page: 1,
    pageSize: FOLLOW_UPS_PAGE_SIZE,
    type: "TASK",
    completed: false,
    search: "",
  })
  const abilities = useActivityAbilities(orgId)
  const { getMemberName } = useMemberNames(orgId)
  const { getLeadName } = useLeadNames(orgId)
  const { getOpportunityName } = useOpportunityNames(orgId)

  const [activityToComplete, setActivityToComplete] =
    useState<ActivityListItemDto | null>(null)

  const groups = useMemo(() => groupFollowUps(activities), [activities])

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

  const getParent = useCallback(
    (activity: ActivityListItemDto) => {
      if (activity.leadId) {
        const name = getLeadName(activity.leadId)
        return name ? { name, kind: "lead" as ActivityParentKind } : null
      }
      if (activity.opportunityId) {
        const name = getOpportunityName(activity.opportunityId)
        return name ? { name, kind: "opportunity" as ActivityParentKind } : null
      }
      return null
    },
    [getLeadName, getOpportunityName]
  )

  const handleViewParent = useCallback(
    (activity: ActivityListItemDto) => {
      if (activity.leadId) onViewLead?.(activity.leadId)
      else if (activity.opportunityId)
        onViewOpportunity?.(activity.opportunityId)
    },
    [onViewLead, onViewOpportunity]
  )

  return (
    <>
      <FollowUpsView
        groups={groups}
        isLoading={isLoading}
        errorMessage={error ? parseApiError(error).message : null}
        copy={{
          title: t("followUps.title"),
          description: t("followUps.description"),
          emptyTitle: t("empty.title"),
          emptyDescription: t("empty.description"),
          overdueLabel: t("timeline.overdue"),
          unknownParent: t("table.unknownParent"),
          unknownAssignee: t("table.unknownAssignee"),
          completeLabel: t("actions.complete"),
        }}
        getGroupLabel={(group) => t(`followUps.groups.${group}`)}
        getAssigneeName={getAssigneeName}
        getParent={getParent}
        formatDate={formatDate}
        canComplete={abilities.canComplete}
        onComplete={setActivityToComplete}
        onViewParent={handleViewParent}
        createAction={
          abilities.canCreate ? <ActivityButton orgId={orgId} /> : undefined
        }
      />

      {activityToComplete ? (
        <CompleteActivity
          orgId={orgId}
          activity={activityToComplete}
          open
          onOpenChange={(open) => {
            if (!open) setActivityToComplete(null)
          }}
        />
      ) : null}
    </>
  )
}
