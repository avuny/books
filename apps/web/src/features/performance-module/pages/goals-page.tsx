import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import { GoalList, MyGoalsList } from "../list/index.js"

export type GoalsPageProps = {
  orgId: string
  /** The route decides how to navigate to the goal page. */
  onViewGoal: (goalId: string) => void
}

type GoalsTab = "goals" | "myGoals"

/**
 * Goals home (`/hr/goals`): the goals list, with "my goals" as a tab
 * (not a route — the onboarding my-tasks precedent). My goals is
 * view-only; edits happen on the goal page.
 */
export function GoalsPage({ orgId, onViewGoal }: GoalsPageProps) {
  const { t } = useTranslation("performance")
  const [tab, setTab] = useState<GoalsTab>("goals")

  return (
    <div className="flex flex-col gap-4">
      <div
        role="tablist"
        aria-label={t("list.goals.title")}
        className="flex flex-wrap gap-1"
      >
        {(
          [
            ["goals", t("list.goals.title")],
            ["myGoals", t("list.myGoals.title")],
          ] as const
        ).map(([value, label]) => (
          <Button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            variant={tab === value ? "default" : "ghost"}
            size="sm"
            onClick={() => setTab(value)}
          >
            {label}
          </Button>
        ))}
      </div>

      {tab === "goals" ? (
        <GoalList orgId={orgId} onViewGoal={onViewGoal} />
      ) : (
        <MyGoalsList orgId={orgId} onViewGoal={onViewGoal} />
      )}
    </div>
  )
}
