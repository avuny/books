import { useState } from "react"
import { Trash2 } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"
import { ConfirmDialog } from "@workspace/ui/blocks/data-table"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { GoalStatusBadge } from "../components/index.js"
import { canDeleteGoal } from "../lib/performance-transitions.js"
import { usePerformanceLabels } from "../lib/use-performance-labels.js"
import {
  useCycleNames,
  useDeleteGoalMutation,
  useGoal,
  usePerformanceAbilities,
} from "../performance-api.js"
import { GoalButton } from "../forms/index.js"

export type GoalDetailsProps = {
  orgId: string
  goalId: string
  /** The route decides how to navigate back to the goals list. */
  onBack: () => void
}

// Goal detail (`/hr/goals/$goalId`): the goal header plus its weight,
// progress, target and due date. Edits happen here; my-goals is a
// read-only tab on the goals page.
export function GoalDetails({ orgId, goalId, onBack }: GoalDetailsProps) {
  const { t } = useTranslation("performance")
  const [showDelete, setShowDelete] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const { goal, isLoading, isError } = useGoal(orgId, goalId)
  const abilities = usePerformanceAbilities(orgId)
  const { getGoalStatusLabel, formatDate, formatDateTime } =
    usePerformanceLabels()
  const { getCycleName } = useCycleNames(orgId)
  const deleteMutation = useDeleteGoalMutation(orgId)

  if (isLoading) return null
  if (isError || !goal) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {t("goal.details.notFound")}
      </p>
    )
  }

  const handleDelete = async () => {
    setActionError(null)
    try {
      await deleteMutation.mutateAsync({ orgId, goalId: goal.id })
      onBack()
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <Button type="button" variant="ghost" size="sm" onClick={onBack}>
          {t("goal.details.back")}
        </Button>
        <h1 className="text-xl font-semibold text-foreground">{goal.title}</h1>
        <p className="text-sm text-muted-foreground">
          {goal.employeeName ?? t("table.unknownEmployee")}
        </p>
      </div>

      <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("goal.details.employeeTitle")}
          </dt>
          <dd className="text-foreground">
            {goal.employeeName ?? t("table.unknownEmployee")}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("goal.details.cycleTitle")}
          </dt>
          <dd className="text-foreground">
            {goal.cycleId
              ? (getCycleName(goal.cycleId) ?? t("table.unknownCycle"))
              : "—"}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("goal.details.statusTitle")}
          </dt>
          <dd>
            <GoalStatusBadge
              status={goal.status}
              label={getGoalStatusLabel(goal.status)}
            />
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("goal.details.weightTitle")}
          </dt>
          <dd className="text-foreground tabular-nums">{goal.weightBps}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("goal.details.progressTitle")}
          </dt>
          <dd className="text-foreground tabular-nums">{goal.progress}%</dd>
        </div>
        {goal.target ? (
          <div className="flex gap-2">
            <dt className="text-muted-foreground">
              {t("goal.details.targetTitle")}
            </dt>
            <dd className="text-foreground">{goal.target}</dd>
          </div>
        ) : null}
        {goal.dueDate ? (
          <div className="flex gap-2">
            <dt className="text-muted-foreground">
              {t("goal.details.dueDate")}
            </dt>
            <dd className="text-foreground tabular-nums">
              {formatDate(goal.dueDate)}
            </dd>
          </div>
        ) : null}
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("goal.details.createdAt")}
          </dt>
          <dd className="text-foreground tabular-nums">
            {formatDateTime(goal.createdAt)}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("goal.details.updatedAt")}
          </dt>
          <dd className="text-foreground tabular-nums">
            {formatDateTime(goal.updatedAt)}
          </dd>
        </div>
      </dl>

      <div className="flex flex-wrap gap-2">
        {abilities.canUpdateGoal ? (
          <GoalButton orgId={orgId} goal={goal} />
        ) : null}
        {abilities.canDeleteGoal && canDeleteGoal(goal.status) ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setShowDelete(true)}
          >
            <Trash2 className="size-4" aria-hidden />
            {t("actions.delete")}
          </Button>
        ) : null}
      </div>

      {actionError ? (
        <p role="alert" className="text-sm text-destructive">
          {actionError}
        </p>
      ) : null}

      <ConfirmDialog
        open={showDelete}
        onOpenChange={(open) => {
          if (!open) {
            setShowDelete(false)
            setActionError(null)
          }
        }}
        title={t("goal.delete.title")}
        description={t("goal.delete.description", { name: goal.title })}
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleDelete}
        isLoading={deleteMutation.isPending}
      />
    </div>
  )
}
