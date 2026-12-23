import type { ActivityListItemDto, FollowUpGroup } from "../types.js"

export type FollowUpBucket = {
  group: FollowUpGroup
  items: ActivityListItemDto[]
}

/**
 * Pure follow-up queue grouping (SPEC §7): OPEN TASKs bucketed by due date
 * against the start of today (local time) — overdue first, then due today,
 * then due this week (the next 7 days), then later. Input order is kept
 * inside each bucket; the caller sorts by due_at first (overdue first).
 * A TASK without a due date cannot happen (ACT-R7) and lands in `later`.
 */
export function groupFollowUps(
  items: readonly ActivityListItemDto[],
  now: Date = new Date()
): FollowUpBucket[] {
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  )
  const endOfToday = new Date(startOfToday)
  endOfToday.setDate(endOfToday.getDate() + 1)
  const endOfWeek = new Date(startOfToday)
  endOfWeek.setDate(endOfWeek.getDate() + 7)

  const buckets: Record<FollowUpGroup, ActivityListItemDto[]> = {
    overdue: [],
    dueToday: [],
    dueThisWeek: [],
    later: [],
  }

  for (const item of items) {
    if (item.type !== "TASK" || item.status !== "OPEN") continue
    const due = item.dueAt ? new Date(item.dueAt) : null
    if (!due || Number.isNaN(due.getTime())) {
      buckets.later.push(item)
    } else if (due < startOfToday) {
      buckets.overdue.push(item)
    } else if (due < endOfToday) {
      buckets.dueToday.push(item)
    } else if (due < endOfWeek) {
      buckets.dueThisWeek.push(item)
    } else {
      buckets.later.push(item)
    }
  }

  return (Object.keys(buckets) as FollowUpGroup[])
    .filter((group) => buckets[group].length > 0)
    .map((group) => ({ group, items: buckets[group] }))
}

/** True when an OPEN TASK is past its due date (overdue badge). */
export function isActivityOverdue(
  item: Pick<ActivityListItemDto, "type" | "status" | "dueAt">,
  now: Date = new Date()
): boolean {
  if (item.type !== "TASK" || item.status !== "OPEN" || !item.dueAt) {
    return false
  }
  return new Date(item.dueAt).getTime() < now.getTime()
}
