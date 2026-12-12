import { describe, expect, it } from "vitest"
import {
  CreateChecklistInstanceSchema,
  CreateChecklistTemplateItemSchema,
  CreateChecklistTemplateSchema,
  CreateFinalSettlementLineSchema,
  CreateFinalSettlementSchema,
  FinalSettlementLineDtoSchema,
  UpdateChecklistTemplateSchema,
  UpdateFinalSettlementLineSchema,
} from "./schemas.js"

describe("onboarding schemas", () => {
  it("accepts a minimal onboarding template", () => {
    const parsed = CreateChecklistTemplateSchema.parse({
      type: "ONBOARDING",
      nameEn: "Onboarding checklist",
      nameAr: "قائمة تعيين",
    })
    expect(parsed.type).toBe("ONBOARDING")
    // isActive is optional with no schema default (the service applies
    // true, the DB default); Zod omits absent optional keys from output,
    // so assert the property directly instead of toMatchObject.
    expect(parsed.isActive).toBeUndefined()
  })

  it("rejects a template with an empty name", () => {
    expect(() =>
      CreateChecklistTemplateSchema.parse({
        type: "ONBOARDING",
        nameEn: "",
        nameAr: "قائمة تعيين",
      })
    ).toThrow()
  })

  it("rejects an update that sends no field", () => {
    expect(() => UpdateChecklistTemplateSchema.parse({})).toThrow()
  })

  it("accepts a template item with a zero due offset", () => {
    expect(
      CreateChecklistTemplateItemSchema.parse({
        titleEn: "Hand over laptop",
        titleAr: "تسليم جهاز",
        ownerRole: "IT",
        dueOffsetDays: 0,
      })
    ).toMatchObject({ ownerRole: "IT", dueOffsetDays: 0 })
  })

  it("rejects a negative due offset", () => {
    expect(() =>
      CreateChecklistTemplateItemSchema.parse({
        titleEn: "Hand over laptop",
        titleAr: "تسليم جهاز",
        ownerRole: "IT",
        dueOffsetDays: -1,
      })
    ).toThrow()
  })

  it("accepts an instance with only template and employee", () => {
    const parsed = CreateChecklistInstanceSchema.parse({
      templateId: "00000000-0000-4000-8000-000000000001",
      employeeId: "00000000-0000-4000-8000-000000000002",
    })
    expect(parsed.templateId).toBe("00000000-0000-4000-8000-000000000001")
    expect(parsed.employeeId).toBe("00000000-0000-4000-8000-000000000002")
    // startDate/dueDate are optional with no schema default; Zod omits
    // absent optional keys from output, so assert them directly.
    expect(parsed.startDate).toBeUndefined()
    expect(parsed.dueDate).toBeUndefined()
  })

  it("rejects an invalid start date", () => {
    expect(() =>
      CreateChecklistInstanceSchema.parse({
        templateId: "00000000-0000-4000-8000-000000000001",
        employeeId: "00000000-0000-4000-8000-000000000002",
        startDate: "2026-13-40",
      })
    ).toThrow()
  })

  it("accepts a settlement for an employee id", () => {
    expect(
      CreateFinalSettlementSchema.parse({
        employeeId: "00000000-0000-4000-8000-000000000002",
      })
    ).toMatchObject({
      employeeId: "00000000-0000-4000-8000-000000000002",
    })
  })

  it("accepts a leave payout line with days and a reviewer amount", () => {
    expect(
      CreateFinalSettlementLineSchema.parse({
        kind: "LEAVE_PAYOUT",
        sourceType: "LEAVE_TYPE",
        sourceId: "00000000-0000-4000-8000-000000000003",
        label: "Unused annual leave",
        amountMinor: "120000",
        balanceHalfUnits: 10,
      })
    ).toMatchObject({ kind: "LEAVE_PAYOUT", balanceHalfUnits: 10 })
  })

  it("accepts a negative recovery amount at the schema layer (the service enforces the sign and the cap)", () => {
    expect(
      CreateFinalSettlementLineSchema.parse({
        kind: "LOAN_RECOVERY",
        label: "Outstanding loan",
        amountMinor: "-50000",
      })
    ).toMatchObject({ amountMinor: "-50000" })
  })

  it("rejects a non-integer amount", () => {
    expect(() =>
      CreateFinalSettlementLineSchema.parse({
        kind: "OTHER_EARNING",
        label: "Bonus",
        amountMinor: "12.5",
      })
    ).toThrow()
  })

  it("accepts a masked line DTO with null amount and sourceData (#464)", () => {
    const line = {
      id: "00000000-0000-4000-8000-000000000001",
      orgId: "00000000-0000-4000-8000-000000000002",
      settlementId: "00000000-0000-4000-8000-000000000003",
      kind: "SALARY_TO_DATE",
      sourceType: "MANUAL",
      sourceId: null,
      sourceData: null,
      label: "Salary to date",
      amountMinor: null,
      balanceHalfUnits: null,
      isPayable: true,
      note: null,
      sortOrder: 0,
      createdBy: "00000000-0000-4000-8000-000000000004",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    }
    expect(FinalSettlementLineDtoSchema.parse(line)).toMatchObject({
      amountMinor: null,
      sourceData: null,
    })
    expect(
      FinalSettlementLineDtoSchema.parse({ ...line, amountMinor: "50000" })
    ).toMatchObject({ amountMinor: "50000" })
  })

  it("rejects a line update that sends no field", () => {
    expect(() => UpdateFinalSettlementLineSchema.parse({})).toThrow()
  })
})
