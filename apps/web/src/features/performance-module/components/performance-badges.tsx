import { Badge } from "@workspace/ui/components/badge"

import type {
  FeedbackRequestStatus,
  GoalStatus,
  ReviewCycleStatus,
  ReviewStatus,
} from "../types.js"

const GOAL_VARIANT: Record<
  GoalStatus,
  "default" | "secondary" | "outline" | "destructive"
> = {
  DRAFT: "outline",
  ACTIVE: "default",
  COMPLETED: "secondary",
  CANCELLED: "outline",
}

export function GoalStatusBadge({
  status,
  label,
}: {
  status: GoalStatus
  /** Already-translated label. */
  label: string
}) {
  return <Badge variant={GOAL_VARIANT[status]}>{label}</Badge>
}

const REVIEW_CYCLE_VARIANT: Record<
  ReviewCycleStatus,
  "default" | "secondary" | "outline" | "destructive"
> = {
  DRAFT: "outline",
  OPEN: "default",
  CLOSED: "secondary",
}

export function ReviewCycleStatusBadge({
  status,
  label,
}: {
  status: ReviewCycleStatus
  /** Already-translated label. */
  label: string
}) {
  return <Badge variant={REVIEW_CYCLE_VARIANT[status]}>{label}</Badge>
}

const REVIEW_VARIANT: Record<
  ReviewStatus,
  "default" | "secondary" | "outline" | "destructive"
> = {
  DRAFT: "outline",
  IN_PROGRESS: "default",
  SUBMITTED: "secondary",
  REVIEWED: "default",
  CLOSED: "secondary",
}

export function ReviewStatusBadge({
  status,
  label,
}: {
  status: ReviewStatus
  /** Already-translated label. */
  label: string
}) {
  return <Badge variant={REVIEW_VARIANT[status]}>{label}</Badge>
}

const FEEDBACK_REQUEST_VARIANT: Record<
  FeedbackRequestStatus,
  "default" | "secondary" | "outline" | "destructive"
> = {
  INVITED: "outline",
  SUBMITTED: "default",
}

export function FeedbackRequestStatusBadge({
  status,
  label,
}: {
  status: FeedbackRequestStatus
  /** Already-translated label. */
  label: string
}) {
  return <Badge variant={FEEDBACK_REQUEST_VARIANT[status]}>{label}</Badge>
}
