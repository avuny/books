
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import {
  CourseList,
  EnrollmentList,
  MandatoryGapsList,
  SessionList,
} from "../list/index.js"

export type TrainingPageProps = {
  orgId: string
  /** The route decides how to navigate to the course page. */
  onViewCourse: (courseId: string) => void
}

type TrainingTab = "courses" | "sessions" | "enrollments" | "mandatoryGaps"

/**
 * Training home (`/hr/training`, D-TRN-1): the course catalog, with
 * sessions, enrollments and mandatory gaps as tabs (sessions and
 * enrollments have no sidebar entry of their own).
 */
export function TrainingPage({ orgId, onViewCourse }: TrainingPageProps) {
  const { t } = useTranslation("training")
  const [tab, setTab] = useState<TrainingTab>("courses")

  return (
    <div className="flex flex-col gap-4">
      <div
        role="tablist"
        aria-label={t("tabs.training.aria")}
        className="flex flex-wrap gap-1"
      >
        {(
          [
            ["courses", t("tabs.training.courses")],
            ["sessions", t("tabs.training.sessions")],
            ["enrollments", t("tabs.training.enrollments")],
            ["mandatoryGaps", t("tabs.training.mandatoryGaps")],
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

      {tab === "courses" ? (
        <CourseList orgId={orgId} onViewCourse={onViewCourse} />
      ) : tab === "sessions" ? (
        <SessionList orgId={orgId} />
      ) : tab === "enrollments" ? (
        <EnrollmentList orgId={orgId} />
      ) : (
        <MandatoryGapsList orgId={orgId} onViewCourse={onViewCourse} />
      )}
    </div>
  )
}
