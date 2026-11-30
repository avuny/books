import { describe, expect, it } from "vitest"

import {
  CompleteActivityFormSchema,
  CreateActivityFormSchema,
  getCreateActivityDefaults,
  toCompleteActivityInput,
  toCreateActivityInput,
  toDatetimeLocal,
  toIsoDueAt,
} from "./activity-form-schema.js"

describe("activity form schema", () => {
  it("accepts a note on a lead and converts it to a create input", () => {
    const parsed = CreateActivityFormSchema.parse({
      parentKind: "lead",
      leadId: "11111111-1111-4111-8111-111111111111",
      opportunityId: "",
      type: "NOTE",
      title: "Called",
      body: "",
      dueAt: "",
      assigneeId: "",
    })
    expect(
      toCreateActivityInput(parsed),
    ).toEqual({
      leadId: "11111111-1111-4111-8111-111111111111",
      opportunityId: null,
      type: "NOTE",
      title: "Called",
      body: null,
      dueAt: null,
      assigneeId: null,
    })
  })

  it("rejects a task without a due date and a form without a parent", () => {
    expect(
      CreateActivityFormSchema.safeParse({
        parentKind: "lead",
        leadId: "11111111-1111-4111-8111-111111111111",
        opportunityId: "",
        type: "TASK",
        title: "Call back",
        body: "",
        dueAt: "",
        assigneeId: "",
      }).success,
    ).toBe(false)
    expect(
      CreateActivityFormSchema.safeParse({
        ...getCreateActivityDefaults(),
        type: "NOTE",
        title: "No parent",
      }).success,
    ).toBe(false)
  })

  it("rejects two parents", () => {
    expect(
      CreateActivityFormSchema.safeParse({
        parentKind: "lead",
        leadId: "11111111-1111-4111-8111-111111111111",
        opportunityId: "22222222-2222-4222-8222-222222222222",
        type: "NOTE",
        title: "Two parents",
        body: "",
        dueAt: "",
        assigneeId: "",
      }).success,
    ).toBe(false)
  })

  it("converts a datetime-local due date to ISO", () => {
    const iso = toIsoDueAt("2026-12-01T10:00")
    expect(iso).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
    expect(new Date(iso ?? "").getTime()).toBe(
      new Date("2026-12-01T10:00").getTime(),
    )
    expect(toIsoDueAt("")).toBeNull()
    expect(toIsoDueAt(null)).toBeNull()
  })

  it("round-trips an ISO due date through the datetime-local input", () => {
    expect(toDatetimeLocal("2026-12-01T10:00:00.000Z")).toMatch(
      /^2026-12-01T\d{2}:00$/,
    )
    expect(toDatetimeLocal(null)).toBe("")
  })

  it("requires a follow-up title and due date when the box is checked", () => {
    const base = {
      outcome: "",
      createFollowUp: true,
      followUpTitle: "",
      followUpBody: "",
      followUpDueAt: "",
      followUpAssigneeId: "",
    }
    expect(CompleteActivityFormSchema.safeParse(base).success).toBe(false)
    const parsed = CompleteActivityFormSchema.parse({
      ...base,
      followUpTitle: "Call again",
      followUpDueAt: "2026-12-05T09:00",
    })
    const input = toCompleteActivityInput(parsed)
    expect(input.followUp?.title).toBe("Call again")
    expect(input.followUp?.dueAt).toMatch(/2026-12-05T/)
  })
})
