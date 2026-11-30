import { describe, expect, it } from "vitest"

import { normalizeActivity, normalizeActivityListItem } from "./activity-api.js"

const RAW = {
  id: "a1",
  orgId: "o1",
  leadId: "l1",
  opportunityId: null,
  type: "TASK" as const,
  status: "OPEN" as const,
  title: "Call back",
  body: "Ask about the budget",
  dueAt: "2026-12-01T10:00:00.000Z",
  completedAt: null,
  cancelledAt: null,
  outcome: null,
  assigneeId: "u1",
  followUpActivityId: null,
  createdBy: "u1",
  createdAt: "2026-11-01T10:00:00.000Z",
  updatedAt: "2026-11-01T10:00:00.000Z",
  deletedAt: null,
}

describe("activity-api normalization", () => {
  it("normalizes a full activity row", () => {
    expect(normalizeActivity(RAW)).toEqual(RAW)
  })

  it("turns missing nullable fields into null", () => {
    const normalized = normalizeActivity({
      id: "a2",
      orgId: "o1",
      type: "NOTE",
      status: "COMPLETED",
      title: "Note",
      assigneeId: "u1",
      createdBy: "u1",
      createdAt: "2026-11-01T10:00:00.000Z",
      updatedAt: "2026-11-01T10:00:00.000Z",
    })
    expect(normalized).toMatchObject({
      leadId: null,
      opportunityId: null,
      body: null,
      dueAt: null,
      completedAt: null,
      cancelledAt: null,
      outcome: null,
      followUpActivityId: null,
      deletedAt: null,
    })
  })

  it("normalizes a list item (no body) the same way", () => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { body: _body, ...listRow } = RAW
    expect(normalizeActivityListItem(listRow)).toMatchObject({
      id: "a1",
      body: null,
      title: "Call back",
    })
  })
})
