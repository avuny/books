import { describe, expect, it } from "vitest"

import {
  diagnoseRuleCoverage,
  RuleCoverageCause,
  RuleCoverageState,
  type CoverageRule,
  type RuleCoverageInput,
} from "./coverage.js"

const CATCH_ALL: CoverageRule = {
  id: "rule-catch-all",
  itemClassId: null,
  partyClassId: null,
  resultTaxCodeId: "code-vat14",
  resultTaxGroupId: null,
}

function input(over: Partial<RuleCoverageInput> = {}): RuleCoverageInput {
  return {
    direction: "SALES",
    hasActiveCode: true,
    rules: [CATCH_ALL],
    itemClassIdsInUse: new Set<string>(),
    partyClassIdsInUse: new Set<string>(),
    codesWithEffectiveRate: new Set(["code-vat14"]),
    ...over,
  }
}

describe("diagnoseRuleCoverage", () => {
  it("is quiet for an organization with no tax configuration at all", () => {
    const result = diagnoseRuleCoverage(
      input({ hasActiveCode: false, rules: [], codesWithEffectiveRate: new Set() })
    )
    expect(result.state).toBe(RuleCoverageState.NOT_CONFIGURED)
    expect(result.causes).toEqual([])
  })

  it("names no rule when codes exist and nothing applies to the direction", () => {
    const result = diagnoseRuleCoverage(input({ rules: [] }))
    expect(result.state).toBe(RuleCoverageState.NO_RULE)
    expect(result.causes).toEqual([
      { cause: RuleCoverageCause.NO_RULE_FOR_DIRECTION, rules: 0 },
    ])
  })

  it("is quiet for a catch-all rule", () => {
    const result = diagnoseRuleCoverage(input())
    expect(result.state).toBe(RuleCoverageState.OK)
    expect(result.causes).toEqual([])
  })

  it("names an item class no item carries as the reason nothing can match", () => {
    const rule: CoverageRule = { ...CATCH_ALL, id: "rule-item-class", itemClassId: "class-unused" }
    const result = diagnoseRuleCoverage(input({ rules: [rule] }))
    expect(result.state).toBe(RuleCoverageState.UNREACHABLE)
    expect(result.causes).toEqual([
      { cause: RuleCoverageCause.UNREACHABLE_ITEM_CLASS, rules: 1 },
    ])
  })

  it("is quiet once an item carries the class the rule matches", () => {
    const rule: CoverageRule = { ...CATCH_ALL, id: "rule-item-class", itemClassId: "class-used" }
    const result = diagnoseRuleCoverage(
      input({ rules: [rule], itemClassIdsInUse: new Set(["class-used"]) })
    )
    expect(result.state).toBe(RuleCoverageState.OK)
    expect(result.causes).toEqual([])
  })

  it("names a party class no party carries", () => {
    const rule: CoverageRule = { ...CATCH_ALL, id: "rule-party-class", partyClassId: "party-unused" }
    const result = diagnoseRuleCoverage(input({ rules: [rule] }))
    expect(result.state).toBe(RuleCoverageState.UNREACHABLE)
    expect(result.causes).toEqual([
      { cause: RuleCoverageCause.UNREACHABLE_PARTY_CLASS, rules: 1 },
    ])
  })

  it("reports one entry per cause when different rules are blocked for different reasons", () => {
    const rules: CoverageRule[] = [
      { ...CATCH_ALL, id: "r1", itemClassId: "class-unused" },
      { ...CATCH_ALL, id: "r2", partyClassId: "party-unused" },
    ]
    const result = diagnoseRuleCoverage(input({ rules }))
    expect(result.state).toBe(RuleCoverageState.UNREACHABLE)
    expect(result.causes).toEqual([
      { cause: RuleCoverageCause.UNREACHABLE_ITEM_CLASS, rules: 1 },
      { cause: RuleCoverageCause.UNREACHABLE_PARTY_CLASS, rules: 1 },
    ])
  })

  it("counts a rule blocked by two conditions under both, once each", () => {
    const rules: CoverageRule[] = [
      { ...CATCH_ALL, id: "r1", itemClassId: "class-unused", partyClassId: "party-unused" },
    ]
    const result = diagnoseRuleCoverage(input({ rules }))
    expect(result.causes).toEqual([
      { cause: RuleCoverageCause.UNREACHABLE_ITEM_CLASS, rules: 1 },
      { cause: RuleCoverageCause.UNREACHABLE_PARTY_CLASS, rules: 1 },
    ])
  })

  it("names a rule whose code has no rate in effect on the date", () => {
    const result = diagnoseRuleCoverage(input({ codesWithEffectiveRate: new Set() }))
    expect(result.state).toBe(RuleCoverageState.UNREACHABLE)
    expect(result.causes).toEqual([
      { cause: RuleCoverageCause.NO_EFFECTIVE_RATE, rules: 1 },
    ])
  })

  it("is quiet while one of several rules can still match", () => {
    const rules: CoverageRule[] = [
      { ...CATCH_ALL, id: "r1", itemClassId: "class-unused" },
      CATCH_ALL,
    ]
    const result = diagnoseRuleCoverage(input({ rules }))
    expect(result.state).toBe(RuleCoverageState.OK)
    expect(result.causes).toEqual([])
  })

  it("treats a group result as resolvable rather than guessing about its members", () => {
    const rule: CoverageRule = {
      id: "rule-group",
      itemClassId: null,
      partyClassId: null,
      resultTaxCodeId: null,
      resultTaxGroupId: "group-1",
    }
    const result = diagnoseRuleCoverage(input({ rules: [rule] }))
    expect(result.state).toBe(RuleCoverageState.OK)
  })

  it("reports the rule count it was given", () => {
    const rules: CoverageRule[] = [CATCH_ALL, { ...CATCH_ALL, id: "r2" }]
    expect(diagnoseRuleCoverage(input({ rules })).ruleCount).toBe(2)
  })
})
