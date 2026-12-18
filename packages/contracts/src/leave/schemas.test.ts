import { describe, expect, it } from "vitest"
import {
  AdjustLeaveLedgerResponseSchema,
  CancelLeaveRequestSchema,
  CreateLeaveLedgerAdjustmentSchema,
  CreateLeavePolicySchema,
  CreateLeaveRequestSchema,
  CreateLeaveTypeSchema,
  DecideLeaveRequestResponseSchema,
  DecideLeaveRequestSchema,
  LeaveBalanceDtoSchema,
  LeaveBalanceOffsetListQuerySchema,
  LeaveLedgerEntryDtoSchema,
  LeaveLedgerOffsetListQuerySchema,
  LeavePolicyDtoSchema,
  LeavePolicyOffsetListQuerySchema,
  LeaveRequestDtoSchema,
  LeaveRequestOffsetListQuerySchema,
  LeaveTypeDtoSchema,
  LeaveTypeOffsetListQuerySchema,
  PreviewLeaveDayCountResponseSchema,
  PreviewLeaveDayCountSchema,
  RunLeaveAccrualResponseSchema,
  RunLeaveAccrualSchema,
  UpdateLeavePolicySchema,
  UpdateLeaveRequestSchema,
  UpdateLeaveTypeSchema,
} from "./schemas.js"

const employeeId = "33333333-3333-4333-8333-333333333333"
const leaveTypeId = "11111111-1111-4111-8111-111111111111"
const requestId = "22222222-2222-4222-8222-222222222222"
const gradeId = "44444444-4444-4444-8444-444444444444"
const orgId = "66666666-6666-4666-8666-666666666666"

// All test data is labeled TEST: no statutory figure is ever used as
// truth (D-HR-8). Entitlement figures below are arbitrary test values.
const createLeaveTypeInput = {
  code: "TEST-ANNUAL",
  nameEn: "Test annual leave",
  nameAr: "إجازة سنوية للاختبار",
  paid: true,
  requiresAttachment: false,
}

describe("leave schemas", () => {
  it("create leave type requires code and names, and defaults the rest (SPEC §3)", () => {
    const parsed = CreateLeaveTypeSchema.parse(createLeaveTypeInput)
    expect(parsed.requiresAttachment).toBe(false)
    expect(parsed.carryOverMode).toBe("NONE")
    expect(parsed.maxConsecutiveDays).toBeUndefined()
    expect(parsed.accrualRuleRef).toBeUndefined()
    expect(parsed.restriction).toBeUndefined()
    expect(
      CreateLeaveTypeSchema.safeParse({ ...createLeaveTypeInput }).success,
    ).toBe(true)
    expect(
      CreateLeaveTypeSchema.safeParse({
        ...createLeaveTypeInput,
        code: "  ",
      }).success,
    ).toBe(false)
  })

  it("create leave type requires a carry-over maximum only with CARRY_UP_TO_DAYS", () => {
    expect(
      CreateLeaveTypeSchema.safeParse({
        ...createLeaveTypeInput,
        carryOverMode: "CARRY_UP_TO_DAYS",
      }).success,
    ).toBe(false)
    expect(
      CreateLeaveTypeSchema.parse({
        ...createLeaveTypeInput,
        carryOverMode: "CARRY_UP_TO_DAYS",
        carryOverMaxHalfUnits: 10,
      }).carryOverMaxHalfUnits,
    ).toBe(10)
    expect(
      CreateLeaveTypeSchema.safeParse({
        ...createLeaveTypeInput,
        carryOverMode: "NONE",
        carryOverMaxHalfUnits: 10,
      }).success,
    ).toBe(false)
    expect(
      CreateLeaveTypeSchema.safeParse({
        ...createLeaveTypeInput,
        carryOverMode: "CARRY_ALL",
        carryOverMaxHalfUnits: 10,
      }).success,
    ).toBe(false)
  })

  it("leave type restriction refuses a max tenure below the min tenure", () => {
    expect(
      CreateLeaveTypeSchema.safeParse({
        ...createLeaveTypeInput,
        restriction: { minTenureMonths: 12, maxTenureMonths: 6 },
      }).success,
    ).toBe(false)
    expect(
      CreateLeaveTypeSchema.parse({
        ...createLeaveTypeInput,
        restriction: { gender: "FEMALE", minTenureMonths: 6 },
      }).restriction,
    ).toEqual({ gender: "FEMALE", minTenureMonths: 6 })
  })

  it("update leave type accepts a partial patch and rejects an empty one", () => {
    expect(UpdateLeaveTypeSchema.parse({ paid: false }).paid).toBe(false)
    expect(UpdateLeaveTypeSchema.safeParse({}).success).toBe(false)
    expect(
      UpdateLeaveTypeSchema.parse({ maxConsecutiveDays: null })
        .maxConsecutiveDays,
    ).toBeNull()
  })

  it("leave type list query defaults to page 1 / 20 and accepts a status filter", () => {
    const parsed = LeaveTypeOffsetListQuerySchema.parse({})
    expect(parsed.page).toBe(1)
    expect(parsed.pageSize).toBe(20)
    expect(parsed.search).toBeUndefined()
    expect(
      LeaveTypeOffsetListQuerySchema.parse({ status: "INACTIVE" }).status,
    ).toBe("INACTIVE")
    expect(
      LeaveTypeOffsetListQuerySchema.parse({ status: "DRAFT" }).status,
    ).toBe("DRAFT")
    expect(
      LeaveTypeOffsetListQuerySchema.safeParse({ pageSize: 101 }).success,
    ).toBe(false)
  })

  it("leave type DTO round-trips a full leave type", () => {
    const dto = {
      id: leaveTypeId,
      orgId,
      code: "TEST-ANNUAL",
      nameEn: "Test annual leave",
      nameAr: "إجازة سنوية للاختبار",
      paid: true,
      requiresAttachment: false,
      maxConsecutiveDays: 10,
      accrualRuleRef: "TEST-MONTHLY-ACCRUAL",
      carryOverMode: "CARRY_UP_TO_DAYS",
      carryOverMaxHalfUnits: 10,
      restriction: null,
      status: "ACTIVE",
      createdAt: "2026-01-15T10:00:00.000Z",
      updatedAt: "2026-01-15T10:00:00.000Z",
      deletedAt: null,
    }
    expect(LeaveTypeDtoSchema.parse(dto)).toEqual(dto)
  })

  it("create leave policy requires a type and entitlement, and refuses a reversed range", () => {
    const parsed = CreateLeavePolicySchema.parse({
      leaveTypeId,
      entitlementHalfUnits: 42,
      effectiveFrom: "2026-01-01",
    })
    expect(parsed.effectiveTo).toBeUndefined()
    expect(parsed.gradeId).toBeUndefined()
    expect(
      CreateLeavePolicySchema.safeParse({
        leaveTypeId,
        gradeId,
        contractType: "FULL_TIME",
        entitlementHalfUnits: 42,
        effectiveFrom: "2026-01-01",
        effectiveTo: "2026-12-31",
      }).success,
    ).toBe(true)
    expect(
      CreateLeavePolicySchema.safeParse({
        leaveTypeId,
        entitlementHalfUnits: 42,
        effectiveFrom: "2026-02-01",
        effectiveTo: "2026-01-01",
      }).success,
    ).toBe(false)
    expect(
      CreateLeavePolicySchema.safeParse({
        leaveTypeId,
        entitlementHalfUnits: -2,
        effectiveFrom: "2026-01-01",
      }).success,
    ).toBe(false)
  })

  it("update leave policy accepts a partial patch and rejects an empty one", () => {
    expect(
      UpdateLeavePolicySchema.parse({ entitlementHalfUnits: 40 })
        .entitlementHalfUnits,
    ).toBe(40)
    expect(UpdateLeavePolicySchema.safeParse({}).success).toBe(false)
    expect(
      UpdateLeavePolicySchema.parse({ effectiveTo: null }).effectiveTo,
    ).toBeNull()
  })

  it("leave policy list query accepts type and effective-on filters", () => {
    const parsed = LeavePolicyOffsetListQuerySchema.parse({
      leaveTypeId,
      effectiveOn: "2026-06-01",
    })
    expect(parsed.leaveTypeId).toBe(leaveTypeId)
    expect(parsed.effectiveOn).toBe("2026-06-01")
    expect(
      LeavePolicyOffsetListQuerySchema.safeParse({ effectiveOn: "2026-13-01" })
        .success,
    ).toBe(false)
  })

  it("leave policy DTO round-trips", () => {
    const dto = {
      id: "77777777-7777-4777-8777-777777777777",
      orgId,
      leaveTypeId,
      gradeId,
      branchId: null,
      contractType: null,
      entitlementHalfUnits: 42,
      effectiveFrom: "2026-01-01",
      effectiveTo: null,
      createdAt: "2026-01-15T10:00:00.000Z",
      updatedAt: "2026-01-15T10:00:00.000Z",
      deletedAt: null,
    }
    expect(LeavePolicyDtoSchema.parse(dto)).toEqual(dto)
  })

  it("ledger adjustment requires a signed non-zero quantity and a reason (SPEC §4 R1)", () => {
    const parsed = CreateLeaveLedgerAdjustmentSchema.parse({
      employeeId,
      leaveTypeId,
      entryType: "ADJUSTMENT",
      quantityHalfUnits: 4,
      reason: "Test correction",
      effectiveDate: "2026-02-01",
    })
    expect(parsed.quantityHalfUnits).toBe(4)
    expect(
      CreateLeaveLedgerAdjustmentSchema.safeParse({
        employeeId,
        leaveTypeId,
        entryType: "ADJUSTMENT",
        quantityHalfUnits: 0,
        reason: "Test correction",
        effectiveDate: "2026-02-01",
      }).success,
    ).toBe(false)
    expect(
      CreateLeaveLedgerAdjustmentSchema.safeParse({
        employeeId,
        leaveTypeId,
        entryType: "ADJUSTMENT",
        quantityHalfUnits: -2,
        reason: "Test correction",
        effectiveDate: "2026-02-01",
      }).success,
    ).toBe(true)
    // USAGE and EXPIRY rows are written by the service, never by the client.
    expect(
      CreateLeaveLedgerAdjustmentSchema.safeParse({
        employeeId,
        leaveTypeId,
        entryType: "USAGE",
        quantityHalfUnits: -2,
        reason: "Test usage",
        effectiveDate: "2026-02-01",
      }).success,
    ).toBe(false)
    expect(
      CreateLeaveLedgerAdjustmentSchema.safeParse({
        employeeId,
        leaveTypeId,
        entryType: "ACCRUAL",
        quantityHalfUnits: 2,
        reason: "Test accrual",
        effectiveDate: "2026-02-01",
        idempotencyKey: "TEST-ACCRUAL-2026-02",
      }).success,
    ).toBe(true)
  })

  it("ledger list query accepts employee, type and entry-type filters", () => {
    const parsed = LeaveLedgerOffsetListQuerySchema.parse({
      employeeId,
      entryType: "ACCRUAL",
    })
    expect(parsed.employeeId).toBe(employeeId)
    expect(parsed.entryType).toBe("ACCRUAL")
  })

  it("ledger entry DTO round-trips, and the balance is a derived integer sum (SPEC §4 R1)", () => {
    const dto = {
      id: "88888888-8888-4888-8888-888888888888",
      orgId,
      employeeId,
      leaveTypeId,
      leaveRequestId: null,
      entryType: "ACCRUAL",
      quantityHalfUnits: 4,
      reason: "Test accrual",
      effectiveDate: "2026-02-01",
      period: "2026-02",
      idempotencyKey: "TEST-ACCRUAL-2026-02",
      createdAt: "2026-02-01T10:00:00.000Z",
      updatedAt: "2026-02-01T10:00:00.000Z",
      deletedAt: null,
    }
    expect(LeaveLedgerEntryDtoSchema.parse(dto)).toEqual(dto)
    expect(
      LeaveLedgerEntryDtoSchema.parse({ ...dto, period: null }).period,
    ).toBeNull()
    // Balance is an integer count of half-day units: 42 accrued, 4 used.
    expect(
      LeaveBalanceDtoSchema.parse({
        employeeId,
        leaveTypeId,
        balanceHalfUnits: 38,
        accruedHalfUnits: 42,
        usedHalfUnits: 4,
        asOfDate: "2026-06-01",
      }).balanceHalfUnits,
    ).toBe(38)
  })

  it("create leave request requires employee, type and a valid range (SPEC §3)", () => {
    const parsed = CreateLeaveRequestSchema.parse({
      employeeId,
      leaveTypeId,
      startDate: "2026-03-02",
      endDate: "2026-03-04",
      reason: "Test leave",
    })
    expect(parsed.startHalfDay).toBe(false)
    expect(parsed.endHalfDay).toBe(false)
    expect(
      CreateLeaveRequestSchema.safeParse({
        employeeId,
        leaveTypeId,
        startDate: "2026-03-04",
        endDate: "2026-03-02",
        reason: "Test leave",
      }).success,
    ).toBe(false)
    expect(
      CreateLeaveRequestSchema.safeParse({
        employeeId,
        leaveTypeId,
        startDate: "2026-03-02",
        endDate: "2026-03-32",
        reason: "Test leave",
      }).success,
    ).toBe(false)
  })

  it("half-day flags apply only to a single-day request", () => {
    expect(
      CreateLeaveRequestSchema.safeParse({
        employeeId,
        leaveTypeId,
        startDate: "2026-03-02",
        endDate: "2026-03-02",
        startHalfDay: true,
        reason: "Test half day",
      }).success,
    ).toBe(true)
    expect(
      CreateLeaveRequestSchema.safeParse({
        employeeId,
        leaveTypeId,
        startDate: "2026-03-02",
        endDate: "2026-03-04",
        startHalfDay: true,
        reason: "Test leave",
      }).success,
    ).toBe(false)
    expect(
      CreateLeaveRequestSchema.safeParse({
        employeeId,
        leaveTypeId,
        startDate: "2026-03-02",
        endDate: "2026-03-02",
        startHalfDay: true,
        endHalfDay: true,
        reason: "Test leave",
      }).success,
    ).toBe(false)
  })

  it("update leave request accepts a partial patch and rejects an empty one", () => {
    expect(
      UpdateLeaveRequestSchema.parse({ reason: "Updated test reason" }).reason,
    ).toBe("Updated test reason")
    expect(UpdateLeaveRequestSchema.safeParse({}).success).toBe(false)
  })

  it("decide leave request requires a decision, cancel accepts an optional note", () => {
    expect(
      DecideLeaveRequestSchema.parse({ decision: "APPROVED" }).decision,
    ).toBe("APPROVED")
    expect(
      DecideLeaveRequestSchema.safeParse({ decision: "PENDING" }).success,
    ).toBe(false)
    expect(CancelLeaveRequestSchema.parse({}).note).toBeUndefined()
  })

  it("leave request list query accepts employee, type and status filters", () => {
    const parsed = LeaveRequestOffsetListQuerySchema.parse({
      employeeId,
      status: "PENDING",
    })
    expect(parsed.employeeId).toBe(employeeId)
    expect(parsed.status).toBe("PENDING")
  })

  it("decide response carries the request and the excused dates", () => {
    const dto = {
      id: requestId,
      orgId,
      employeeId,
      leaveTypeId,
      startDate: "2026-03-02",
      endDate: "2026-03-04",
      startHalfDay: false,
      endHalfDay: false,
      daysHalfUnits: 6,
      status: "APPROVED",
      requestedBy: "99999999-9999-4999-8999-999999999999",
      approvers: ["55555555-5555-4555-8555-555555555555"],
      currentApproverId: null,
      decidedBy: "55555555-5555-4555-8555-555555555555",
      decidedAt: "2026-03-05T10:00:00.000Z",
      decisionNote: null,
      reason: "Test leave",
      createdAt: "2026-01-15T10:00:00.000Z",
      updatedAt: "2026-03-05T10:00:00.000Z",
      deletedAt: null,
    }
    expect(
      DecideLeaveRequestResponseSchema.parse({
        request: dto,
        excusedDates: ["2026-03-02", "2026-03-03", "2026-03-04"],
      }).excusedDates,
    ).toEqual(["2026-03-02", "2026-03-03", "2026-03-04"])
    expect(
      DecideLeaveRequestResponseSchema.parse({
        request: { ...dto, status: "REJECTED" },
        excusedDates: [],
      }).excusedDates,
    ).toEqual([])
  })

  it("adjust response carries the entry and the balance after the row", () => {
    const entry = {
      id: "88888888-8888-4888-8888-888888888888",
      orgId,
      employeeId,
      leaveTypeId,
      leaveRequestId: null,
      entryType: "ADJUSTMENT",
      quantityHalfUnits: 4,
      reason: "Test correction",
      effectiveDate: "2026-02-01",
      period: null,
      idempotencyKey: null,
      createdAt: "2026-02-01T10:00:00.000Z",
      updatedAt: "2026-02-01T10:00:00.000Z",
      deletedAt: null,
    }
    expect(
      AdjustLeaveLedgerResponseSchema.parse({
        entry,
        balanceHalfUnits: 46,
      }).balanceHalfUnits,
    ).toBe(46)
  })

  it("accrual run defaults the limit and accepts a period and employee filter", () => {
    const parsed = RunLeaveAccrualSchema.parse({ period: "2026-02" })
    expect(parsed.limit).toBe(100)
    expect(
      RunLeaveAccrualSchema.safeParse({ period: "2026-02", limit: 501 })
        .success,
    ).toBe(false)
    expect(
      RunLeaveAccrualResponseSchema.parse({
        period: "2026-02",
        processed: 3,
        created: 2,
        skipped: 1,
        reasons: [],
      }).created,
    ).toBe(2)
    // #1571: the run must be able to say why it credited nothing.
    const explained = RunLeaveAccrualResponseSchema.parse({
      period: "2026-02",
      processed: 3,
      created: 0,
      skipped: 3,
      reasons: [{ reason: "NO_ACCRUAL_RATE_CONFIGURED", count: 3 }],
    })
    expect(explained.reasons[0]?.reason).toBe("NO_ACCRUAL_RATE_CONFIGURED")
    expect(
      RunLeaveAccrualResponseSchema.safeParse({
        period: "2026-02",
        processed: 1,
        created: 0,
        skipped: 1,
        reasons: [{ reason: "SOMETHING_ELSE", count: 1 }],
      }).success,
    ).toBe(false)
  })

  it("balance list query requires an employee and accepts a type filter", () => {
    const parsed = LeaveBalanceOffsetListQuerySchema.parse({ employeeId })
    expect(parsed.employeeId).toBe(employeeId)
    expect(parsed.page).toBe(1)
    expect(
      LeaveBalanceOffsetListQuerySchema.safeParse({}).success,
    ).toBe(false)
  })

  it("day-count preview requires employee, type and a valid range", () => {
    const parsed = PreviewLeaveDayCountSchema.parse({
      employeeId,
      leaveTypeId,
      startDate: "2026-03-02",
      endDate: "2026-03-04",
    })
    expect(parsed.startHalfDay).toBe(false)
    expect(
      PreviewLeaveDayCountSchema.safeParse({
        employeeId,
        leaveTypeId,
        startDate: "2026-03-04",
        endDate: "2026-03-02",
      }).success,
    ).toBe(false)
    expect(
      PreviewLeaveDayCountResponseSchema.parse({
        daysHalfUnits: 6,
        workingDates: ["2026-03-02", "2026-03-03", "2026-03-04"],
      }).daysHalfUnits,
    ).toBe(6)
  })

  it("leave request DTO round-trips a full request", () => {
    const dto = {
      id: requestId,
      orgId,
      employeeId,
      leaveTypeId,
      startDate: "2026-03-02",
      endDate: "2026-03-04",
      startHalfDay: false,
      endHalfDay: false,
      daysHalfUnits: 6,
      status: "PENDING",
      requestedBy: "99999999-9999-4999-8999-999999999999",
      approvers: ["55555555-5555-4555-8555-555555555555"],
      currentApproverId: "55555555-5555-4555-8555-555555555555",
      decidedBy: null,
      decidedAt: null,
      decisionNote: null,
      reason: "Test leave",
      createdAt: "2026-01-15T10:00:00.000Z",
      updatedAt: "2026-01-15T10:00:00.000Z",
      deletedAt: null,
    }
    expect(LeaveRequestDtoSchema.parse(dto)).toEqual(dto)
  })
})
