import { describe, expect, it } from "vitest"

import { coverageNoticeLines } from "./tax-coverage"
import type { TaxRuleCoverage } from "./types"

const SALES = "Sales"

function coverage(over: Partial<TaxRuleCoverage> = {}): TaxRuleCoverage {
  return {
    direction: "SALES",
    state: "OK",
    ruleCount: 1,
    causes: [],
    ...over,
  }
}

describe("coverageNoticeLines", () => {
  it("says nothing while a rule can match", () => {
    expect(coverageNoticeLines(coverage(), SALES)).toEqual([])
  })

  it("says nothing for an organization with no tax configuration at all", () => {
    expect(
      coverageNoticeLines(
        coverage({ state: "NOT_CONFIGURED", ruleCount: 0 }),
        SALES
      )
    ).toEqual([])
  })

  it("says nothing before the query has answered", () => {
    expect(coverageNoticeLines(null, SALES)).toEqual([])
    expect(coverageNoticeLines(undefined, SALES)).toEqual([])
  })

  it("names the cause when no rule applies to the direction", () => {
    const lines = coverageNoticeLines(
      coverage({
        state: "NO_RULE",
        ruleCount: 0,
        causes: [{ cause: "NO_RULE_FOR_DIRECTION", rules: 0 }],
      }),
      SALES
    )
    expect(lines).toEqual([
      {
        cause: "NO_RULE_FOR_DIRECTION",
        values: { rules: 0, direction: SALES },
      },
    ])
  })

  it("names an item class no item carries", () => {
    const lines = coverageNoticeLines(
      coverage({
        state: "UNREACHABLE",
        causes: [{ cause: "UNREACHABLE_ITEM_CLASS", rules: 2 }],
      }),
      SALES
    )
    expect(lines).toEqual([
      {
        cause: "UNREACHABLE_ITEM_CLASS",
        values: { rules: 2, direction: SALES },
      },
    ])
  })

  it("shows one line per cause when two rules are blocked for different reasons", () => {
    const lines = coverageNoticeLines(
      coverage({
        state: "UNREACHABLE",
        ruleCount: 2,
        causes: [
          { cause: "UNREACHABLE_ITEM_CLASS", rules: 1 },
          { cause: "NO_EFFECTIVE_RATE", rules: 1 },
        ],
      }),
      SALES
    )
    expect(lines.map((l) => l.cause)).toEqual([
      "UNREACHABLE_ITEM_CLASS",
      "NO_EFFECTIVE_RATE",
    ])
  })
})
