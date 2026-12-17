import { describe, expect, it } from "vitest"

import {
  ACTIVITY_CANCEL_REASON_MAX_LENGTH,
  CancelActivitySchema,
  activityTranslationsAr,
  activityTranslationsEn,
} from "@avuny/contracts/activity"

import {
  cancelActivityFormSchema,
  completeActivityFormSchema,
  createActivityFormSchema,
  getCompleteActivityDefaults,
  getCreateActivityDefaults,
  toCompleteActivityInput,
  toCreateActivityInput,
  toDatetimeLocal,
  toIsoDueAt,
  updateActivityFormSchema,
  type ActivityFormValidationStrings,
} from "./activity-form-schema.js"

/** The locale files are the source of the messages, never literals here. */
const EN: ActivityFormValidationStrings = activityTranslationsEn.validation
const AR: ActivityFormValidationStrings = activityTranslationsAr.validation

/**
 * Distinct sentinels: if any message surfaces that is not one of these, it
 * is a zod default (or a leftover literal) leaking through.
 */
const SENTINEL: ActivityFormValidationStrings = {
  invalidId: "SENTINEL_INVALID_ID",
  invalidDate: "SENTINEL_INVALID_DATE",
  chooseLeadOrDeal: "SENTINEL_CHOOSE_LEAD_OR_DEAL",
  followUpTaskDueDate: "SENTINEL_FOLLOW_UP_TASK_DUE_DATE",
  followUpTitleRequired: "SENTINEL_FOLLOW_UP_TITLE_REQUIRED",
  titleTooShort: "SENTINEL_TITLE_TOO_SHORT",
  titleTooLong: "SENTINEL_TITLE_TOO_LONG",
  bodyTooLong: "SENTINEL_BODY_TOO_LONG",
  outcomeTooLong: "SENTINEL_OUTCOME_TOO_LONG",
  reasonTooLong: "SENTINEL_REASON_TOO_LONG",
}

const CreateActivityFormSchema = createActivityFormSchema(EN)
const CompleteActivityFormSchema = completeActivityFormSchema(EN)

function messages(result: {
  success: boolean
  error?: { issues: readonly { message: string }[] }
}): string[] {
  return result.success
    ? []
    : (result.error?.issues.map((issue) => issue.message) ?? [])
}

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
    expect(toCreateActivityInput(parsed)).toEqual({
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
      }).success
    ).toBe(false)
    expect(
      CreateActivityFormSchema.safeParse({
        ...getCreateActivityDefaults(),
        type: "NOTE",
        title: "No parent",
      }).success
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
      }).success
    ).toBe(false)
  })

  it("converts a datetime-local due date to ISO", () => {
    const iso = toIsoDueAt("2026-12-01T10:00")
    expect(iso).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
    expect(new Date(iso ?? "").getTime()).toBe(
      new Date("2026-12-01T10:00").getTime()
    )
    expect(toIsoDueAt("")).toBeNull()
    expect(toIsoDueAt(null)).toBeNull()
  })

  it("round-trips an ISO due date through the datetime-local input", () => {
    expect(toDatetimeLocal("2026-12-01T10:00:00.000Z")).toMatch(
      /^2026-12-01T\d{2}:00$/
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

describe("activity validation copy (#1176)", () => {
  it("keeps the English wording byte-identical, including zod defaults", () => {
    expect(EN).toEqual({
      invalidId: "Invalid id",
      invalidDate: "Invalid date",
      chooseLeadOrDeal: "Choose a lead or a deal",
      followUpTaskDueDate: "A follow-up task needs a due date",
      followUpTitleRequired: "A follow-up needs a title",
      titleTooShort: "Too small: expected string to have >=1 characters",
      titleTooLong: "Too big: expected string to have <=150 characters",
      bodyTooLong: "Too big: expected string to have <=2000 characters",
      outcomeTooLong: "Too big: expected string to have <=1000 characters",
      reasonTooLong: "Too big: expected string to have <=500 characters",
    })
  })

  it("surfaces only the supplied strings across all four forms", () => {
    const create = createActivityFormSchema(SENTINEL)
    const update = updateActivityFormSchema(SENTINEL)
    const complete = completeActivityFormSchema(SENTINEL)
    const cancel = cancelActivityFormSchema(SENTINEL)
    const leadId = "11111111-1111-4111-8111-111111111111"

    const surfaced = [
      ...messages(
        create.safeParse({
          ...getCreateActivityDefaults(),
          leadId: "not-an-id",
          title: "",
          body: "x".repeat(2001),
          dueAt: "not-a-date",
        })
      ),
      ...messages(
        create.safeParse({
          ...getCreateActivityDefaults(),
          type: "TASK",
          title: "x".repeat(151),
        })
      ),
      ...messages(
        update.safeParse({
          title: "",
          body: "x".repeat(2001),
          dueAt: "not-a-date",
          assigneeId: "not-an-id",
        })
      ),
      ...messages(
        complete.safeParse({
          ...getCompleteActivityDefaults(),
          outcome: "x".repeat(1001),
          createFollowUp: true,
          followUpTitle: "x".repeat(151),
          followUpBody: "x".repeat(2001),
          followUpDueAt: "not-a-date",
          followUpAssigneeId: "not-an-id",
        })
      ),
      ...messages(
        complete.safeParse({
          ...getCompleteActivityDefaults(),
          createFollowUp: true,
        })
      ),
      ...messages(
        cancel.safeParse({
          reason: "x".repeat(ACTIVITY_CANCEL_REASON_MAX_LENGTH + 1),
        })
      ),
      ...messages(
        create.safeParse({
          ...getCreateActivityDefaults(),
          leadId,
          type: "TASK",
          title: "Call back",
        })
      ),
    ]

    expect(new Set(surfaced)).toEqual(new Set(Object.values(SENTINEL)))
  })

  it("caps the cancel reason at the same bound as the API schema", () => {
    const cancel = cancelActivityFormSchema(EN)
    const atBound = "x".repeat(ACTIVITY_CANCEL_REASON_MAX_LENGTH)
    const overBound = "x".repeat(ACTIVITY_CANCEL_REASON_MAX_LENGTH + 1)

    expect(cancel.safeParse({ reason: atBound }).success).toBe(true)
    expect(CancelActivitySchema.safeParse({ reason: atBound }).success).toBe(
      true
    )
    expect(messages(cancel.safeParse({ reason: overBound }))).toEqual([
      EN.reasonTooLong,
    ])
    expect(
      CancelActivitySchema.safeParse({ reason: overBound }).success
    ).toBe(false)
  })

  it("renders the Arabic messages from the real locale file", () => {
    const result = createActivityFormSchema(AR).safeParse({
      ...getCreateActivityDefaults(),
      type: "TASK",
      title: "",
    })

    expect(messages(result)).toEqual(
      expect.arrayContaining([
        AR.titleTooShort,
        AR.chooseLeadOrDeal,
        AR.followUpTaskDueDate,
      ])
    )
    expect(messages(result)).not.toContain(EN.chooseLeadOrDeal)
  })
})
