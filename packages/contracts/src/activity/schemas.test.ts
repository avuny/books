import { describe, expect, it } from "vitest"
import {
  ActivityOffsetListQuerySchema,
  CompleteActivitySchema,
  CreateActivitySchema,
  UpdateActivitySchema,
} from "./schemas.js"

const LEAD_ID = "11111111-1111-4111-8111-111111111111"
const OPP_ID = "22222222-2222-4222-8222-222222222222"

describe("activity schemas", () => {
  it("create accepts a TASK on a lead with a due date", () => {
    const parsed = CreateActivitySchema.parse({
      leadId: LEAD_ID,
      type: "TASK",
      title: "Call Sara",
      dueAt: "2026-12-01T09:00:00.000Z",
    })
    expect(parsed.type).toBe("TASK")
    expect(parsed.leadId).toBe(LEAD_ID)
  })

  it("create accepts a NOTE on an opportunity without a due date", () => {
    const parsed = CreateActivitySchema.parse({
      opportunityId: OPP_ID,
      type: "NOTE",
      title: "Met at the event",
    })
    expect(parsed.dueAt).toBeUndefined()
  })

  it("update requires at least one field", () => {
    expect(UpdateActivitySchema.safeParse({}).success).toBe(false)
    expect(
      UpdateActivitySchema.safeParse({ title: "New title" }).success
    ).toBe(true)
  })

  it("update carries no status / parent / type field (ACT-R4)", () => {
    const parsed = UpdateActivitySchema.parse({ title: "New title" })
    expect(parsed).not.toHaveProperty("status")
    expect(parsed).not.toHaveProperty("leadId")
    expect(parsed).not.toHaveProperty("type")
  })

  it("complete accepts an outcome and an optional follow-up with dueAt", () => {
    const parsed = CompleteActivitySchema.parse({
      outcome: "Agreed to meet Tuesday",
      followUp: { title: "Send proposal", dueAt: "2026-12-03T09:00:00.000Z" },
    })
    expect(parsed.followUp?.title).toBe("Send proposal")
    expect(
      CompleteActivitySchema.safeParse({ followUp: { title: "No due" } })
        .success
    ).toBe(false)
  })

  it("list query defaults page/pageSize and rejects two parents", () => {
    const parsed = ActivityOffsetListQuerySchema.parse({})
    expect(parsed.page).toBe(1)
    expect(parsed.pageSize).toBe(20)
    expect(
      ActivityOffsetListQuerySchema.safeParse({
        leadId: LEAD_ID,
        opportunityId: OPP_ID,
      }).success
    ).toBe(false)
  })
})
