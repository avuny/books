import { describe, expect, it } from "vitest"
import {
  ASSET_HANDOVER_STATUSES,
  CHECKLIST_INSTANCE_ITEM_STATUSES,
  CHECKLIST_INSTANCE_STATUSES,
  CHECKLIST_ITEM_OWNER_ROLES,
  CHECKLIST_TEMPLATE_TYPES,
  FINAL_SETTLEMENT_LINE_KINDS,
  FINAL_SETTLEMENT_LINE_SOURCE_TYPES,
  FINAL_SETTLEMENT_STATUSES,
  ONBOARDING_AUDIT_EVENTS,
} from "./constants.js"

describe("onboarding constants", () => {
  it("template types cover joining and leaving", () => {
    expect(CHECKLIST_TEMPLATE_TYPES).toEqual(["ONBOARDING", "OFFBOARDING"])
  })

  it("instance statuses cover the full lifecycle", () => {
    expect(CHECKLIST_INSTANCE_STATUSES).toEqual([
      "NOT_STARTED",
      "IN_PROGRESS",
      "COMPLETED",
      "CANCELLED",
    ])
  })

  it("instance item statuses cover pending, completed and skipped", () => {
    expect(CHECKLIST_INSTANCE_ITEM_STATUSES).toEqual([
      "PENDING",
      "COMPLETED",
      "SKIPPED",
    ])
  })

  it("settlement statuses follow DRAFT → REVIEWED → APPROVED → POSTED", () => {
    expect(FINAL_SETTLEMENT_STATUSES).toEqual([
      "DRAFT",
      "REVIEWED",
      "APPROVED",
      "POSTED",
    ])
  })

  it("settlement line kinds cover leave, salary, recoveries and other", () => {
    expect(FINAL_SETTLEMENT_LINE_KINDS).toEqual([
      "LEAVE_PAYOUT",
      "SALARY_TO_DATE",
      "LOAN_RECOVERY",
      "ADVANCE_RECOVERY",
      "OTHER_EARNING",
      "OTHER_DEDUCTION",
    ])
  })

  it("line source types cover leave, loan, advance and manual", () => {
    expect(FINAL_SETTLEMENT_LINE_SOURCE_TYPES).toEqual([
      "LEAVE_TYPE",
      "LOAN",
      "ADVANCE",
      "MANUAL",
    ])
  })

  it("owner roles cover employee, manager, HR, IT and other", () => {
    expect(CHECKLIST_ITEM_OWNER_ROLES).toEqual([
      "EMPLOYEE",
      "MANAGER",
      "HR",
      "IT",
      "OTHER",
    ])
  })

  it("handover statuses cover pending and handed over", () => {
    expect(ASSET_HANDOVER_STATUSES).toEqual(["PENDING", "HANDED_OVER"])
  })

  it("audit events are namespaced per resource", () => {
    expect(ONBOARDING_AUDIT_EVENTS.CHECKLIST_TEMPLATE_CREATED).toBe(
      "hr_checklist_template.created"
    )
    expect(ONBOARDING_AUDIT_EVENTS.CHECKLIST_INSTANCE_CREATED).toBe(
      "hr_checklist_instance.created"
    )
    expect(ONBOARDING_AUDIT_EVENTS.FINAL_SETTLEMENT_APPROVED).toBe(
      "hr_final_settlement.approved"
    )
    expect(ONBOARDING_AUDIT_EVENTS.FINAL_SETTLEMENT_POSTED).toBe(
      "hr_final_settlement.posted"
    )
    expect(ONBOARDING_AUDIT_EVENTS.FINAL_SETTLEMENT_SENSITIVE_READ).toBe(
      "hr_final_settlement.sensitive_read"
    )
  })
})
