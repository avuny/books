import { describe, expect, it } from "vitest"

import {
  allowedSettlementActions,
  canCancelChecklistInstance,
  canCompleteAssetHandover,
  canCompleteChecklistInstanceItem,
  canDeleteChecklistInstance,
  canDeleteFinalSettlement,
  canEditFinalSettlementLine,
  canReopenChecklistInstanceItem,
  canSkipChecklistInstanceItem,
} from "./onboarding-transitions.js"

describe("onboarding transitions", () => {
  it("instance items complete/skip only from PENDING; required items never skip", () => {
    expect(canCompleteChecklistInstanceItem("PENDING")).toBe(true)
    expect(canCompleteChecklistInstanceItem("COMPLETED")).toBe(false)
    expect(canSkipChecklistInstanceItem("PENDING")).toBe(true)
    expect(canSkipChecklistInstanceItem("SKIPPED")).toBe(false)
    expect(canReopenChecklistInstanceItem("COMPLETED")).toBe(true)
    expect(canReopenChecklistInstanceItem("SKIPPED")).toBe(true)
    expect(canReopenChecklistInstanceItem("PENDING")).toBe(false)
  })

  it("instances cancel only while open and never delete once completed", () => {
    expect(canCancelChecklistInstance("NOT_STARTED")).toBe(true)
    expect(canCancelChecklistInstance("IN_PROGRESS")).toBe(true)
    expect(canCancelChecklistInstance("COMPLETED")).toBe(false)
    expect(canCancelChecklistInstance("CANCELLED")).toBe(false)
    expect(canDeleteChecklistInstance("COMPLETED")).toBe(false)
    expect(canDeleteChecklistInstance("IN_PROGRESS")).toBe(true)
  })

  it("handovers complete only while pending", () => {
    expect(canCompleteAssetHandover("PENDING")).toBe(true)
    expect(canCompleteAssetHandover("HANDED_OVER")).toBe(false)
  })

  it("settlements move DRAFT → REVIEWED → APPROVED → POSTED; lines edit only in DRAFT", () => {
    expect(allowedSettlementActions("DRAFT")).toEqual(["review"])
    expect(allowedSettlementActions("REVIEWED")).toEqual(["approve"])
    expect(allowedSettlementActions("APPROVED")).toEqual(["post"])
    expect(allowedSettlementActions("POSTED")).toEqual([])
    expect(canDeleteFinalSettlement("DRAFT")).toBe(true)
    expect(canDeleteFinalSettlement("REVIEWED")).toBe(false)
    expect(canEditFinalSettlementLine("DRAFT")).toBe(true)
    expect(canEditFinalSettlementLine("APPROVED")).toBe(false)
  })
})
