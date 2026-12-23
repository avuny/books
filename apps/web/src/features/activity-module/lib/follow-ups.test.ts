import { describe, expect, it } from "vitest"

import type { ActivityListItemDto } from "../types.js"
import { groupFollowUps, isActivityOverdue } from "./follow-ups.js"

const NOW = new Date("2026-11-30T10:00:00")

function task(
  overrides: Partial<ActivityListItemDto> & { id: string }
): ActivityListItemDto {
  return {
    orgId: "org-1",
    leadId: "lead-1",
    opportunityId: null,
    type: "TASK",
    status: "OPEN",
    title: `Task ${overrides.id}`,
    body: null,
    dueAt: "2026-12-01T10:00:00.000Z",
    completedAt: null,
    cancelledAt: null,
    outcome: null,
    assigneeId: "user-1",
    followUpActivityId: null,
    createdBy: "user-1",
    createdAt: "2026-11-01T10:00:00.000Z",
    updatedAt: "2026-11-01T10:00:00.000Z",
    deletedAt: null,
    ...overrides,
  }
}

describe("groupFollowUps", () => {
  it("buckets open tasks by due date and skips the rest", () => {
    const groups = groupFollowUps(
      [
        task({ id: "past", dueAt: "2026-11-29T09:00:00.000Z" }),
        task({ id: "today", dueAt: "2026-11-30T15:00:00.000Z" }),
        task({ id: "week", dueAt: "2026-12-03T09:00:00.000Z" }),
        task({ id: "later", dueAt: "2026-12-20T09:00:00.000Z" }),
        task({
          id: "done",
          status: "COMPLETED",
          dueAt: "2026-11-29T09:00:00.000Z",
        }),
        task({ id: "note", type: "NOTE", dueAt: "2026-11-29T09:00:00.000Z" }),
        task({
          id: "cancelled",
          status: "CANCELLED",
          dueAt: "2026-11-29T09:00:00.000Z",
        }),
      ],
      NOW
    )
    expect(groups.map((g) => g.group)).toEqual([
      "overdue",
      "dueToday",
      "dueThisWeek",
      "later",
    ])
    expect(groups[0]?.items.map((i) => i.id)).toEqual(["past"])
    expect(groups[1]?.items.map((i) => i.id)).toEqual(["today"])
    expect(groups[2]?.items.map((i) => i.id)).toEqual(["week"])
    expect(groups[3]?.items.map((i) => i.id)).toEqual(["later"])
  })

  it("omits empty buckets", () => {
    expect(groupFollowUps([], NOW)).toEqual([])
    expect(
      groupFollowUps(
        [task({ id: "past", dueAt: "2026-11-29T09:00:00.000Z" })],
        NOW
      ).map((g) => g.group)
    ).toEqual(["overdue"])
  })
})

describe("isActivityOverdue", () => {
  it("is true only for open tasks past due", () => {
    expect(
      isActivityOverdue(
        task({ id: "a", dueAt: "2026-11-29T09:00:00.000Z" }),
        NOW
      )
    ).toBe(true)
    expect(
      isActivityOverdue(
        task({ id: "b", dueAt: "2026-12-01T09:00:00.000Z" }),
        NOW
      )
    ).toBe(false)
    expect(
      isActivityOverdue(
        task({
          id: "c",
          status: "COMPLETED",
          dueAt: "2026-11-29T09:00:00.000Z",
        }),
        NOW
      )
    ).toBe(false)
    expect(isActivityOverdue(task({ id: "d", type: "NOTE" }), NOW)).toBe(false)
  })
})
