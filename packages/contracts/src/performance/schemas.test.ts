import { describe, expect, it } from "vitest"
import {
  CreateFeedbackRequestSchema,
  CreateGoalSchema,
  CreateReviewCycleSchema,
  CreateReviewSchema,
  CreateReviewTemplateSchema,
  UpdateGoalSchema,
  UpdateReviewCycleSchema,
  UpdateReviewTemplateSchema,
} from "./schemas.js"

describe("performance schemas", () => {
  it("accepts a minimal goal", () => {
    const parsed = CreateGoalSchema.parse({
      employeeId: "00000000-0000-4000-8000-000000000002",
      title: "Grow the enterprise pipeline",
      weightBps: 5000,
    })
    expect(parsed.title).toBe("Grow the enterprise pipeline")
    expect(parsed.weightBps).toBe(5000)
    // cycleId/target/dueDate/progress are optional with no schema
    // default (the service applies DRAFT status and progress 0, the
    // DB default); Zod omits absent optional keys from output, so
    // assert the property directly instead of toMatchObject.
    expect(parsed.cycleId).toBeUndefined()
    expect(parsed.target).toBeUndefined()
    expect(parsed.dueDate).toBeUndefined()
    expect(parsed.progress).toBeUndefined()
  })

  it("rejects a goal with an empty title", () => {
    expect(() =>
      CreateGoalSchema.parse({
        employeeId: "00000000-0000-4000-8000-000000000002",
        title: "",
        weightBps: 5000,
      })
    ).toThrow()
  })

  it("rejects a goal weight above 10000 bps", () => {
    expect(() =>
      CreateGoalSchema.parse({
        employeeId: "00000000-0000-4000-8000-000000000002",
        title: "Grow the enterprise pipeline",
        weightBps: 10001,
      })
    ).toThrow()
  })

  it("rejects a goal progress above 100", () => {
    expect(() =>
      CreateGoalSchema.parse({
        employeeId: "00000000-0000-4000-8000-000000000002",
        title: "Grow the enterprise pipeline",
        weightBps: 5000,
        progress: 101,
      })
    ).toThrow()
  })

  it("rejects an invalid goal due date", () => {
    expect(() =>
      CreateGoalSchema.parse({
        employeeId: "00000000-0000-4000-8000-000000000002",
        title: "Grow the enterprise pipeline",
        weightBps: 5000,
        dueDate: "2026-13-40",
      })
    ).toThrow()
  })

  it("rejects a goal update that sends no field", () => {
    expect(() => UpdateGoalSchema.parse({})).toThrow()
  })

  it("accepts a cycle with a period", () => {
    expect(
      CreateReviewCycleSchema.parse({
        name: "2026 annual review",
        periodStart: "2026-01-01",
        periodEnd: "2026-12-31",
      })
    ).toMatchObject({ name: "2026 annual review" })
  })

  it("rejects a cycle update that sends no field", () => {
    expect(() => UpdateReviewCycleSchema.parse({})).toThrow()
  })

  it("accepts a template with one section and a rating scale", () => {
    const parsed = CreateReviewTemplateSchema.parse({
      name: "Standard review",
      sections: [
        { key: "impact", title: "Impact", sortOrder: 0 },
      ],
      ratingScale: {
        min: 1,
        max: 5,
        labels: [
          { value: 1, label: "Needs improvement" },
          { value: 5, label: "Exceptional" },
        ],
      },
    })
    expect(parsed.sections).toHaveLength(1)
    expect(parsed.ratingScale.max).toBe(5)
    expect(parsed.isActive).toBeUndefined()
  })

  it("rejects a template with no sections", () => {
    expect(() =>
      CreateReviewTemplateSchema.parse({
        name: "Standard review",
        sections: [],
        ratingScale: {
          min: 1,
          max: 5,
          labels: [{ value: 1, label: "Needs improvement" }],
        },
      })
    ).toThrow()
  })

  it("rejects a rating scale whose max is not greater than its min", () => {
    expect(() =>
      CreateReviewTemplateSchema.parse({
        name: "Standard review",
        sections: [{ key: "impact", title: "Impact", sortOrder: 0 }],
        ratingScale: {
          min: 5,
          max: 5,
          labels: [{ value: 5, label: "Top" }],
        },
      })
    ).toThrow()
  })

  it("rejects a template update that sends no field", () => {
    expect(() => UpdateReviewTemplateSchema.parse({})).toThrow()
  })

  it("accepts a review for a cycle and an employee", () => {
    const parsed = CreateReviewSchema.parse({
      cycleId: "00000000-0000-4000-8000-000000000001",
      employeeId: "00000000-0000-4000-8000-000000000002",
    })
    expect(parsed.cycleId).toBe("00000000-0000-4000-8000-000000000001")
    expect(parsed.employeeId).toBe("00000000-0000-4000-8000-000000000002")
    expect(parsed.templateId).toBeUndefined()
  })

  it("accepts a feedback request for a respondent", () => {
    expect(
      CreateFeedbackRequestSchema.parse({
        respondentId: "00000000-0000-4000-8000-000000000003",
      })
    ).toMatchObject({
      respondentId: "00000000-0000-4000-8000-000000000003",
    })
  })
})
