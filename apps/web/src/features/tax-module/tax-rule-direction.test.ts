import { describe, expect, it } from "vitest"

import {
  RULE_DIRECTION_DEFAULT,
  RULE_DIRECTION_OPTIONS,
  ruleDirectionChoices,
  ruleDirectionPayload,
  ruleDirectionValue,
} from "./tax-rule-direction"

describe("rule direction options (#1835)", () => {
  it("offers all directions first and never offers BOTH for a new rule", () => {
    expect(RULE_DIRECTION_OPTIONS).toEqual([
      "",
      "SALES",
      "PURCHASES",
      "PAYROLL",
    ])
    expect(RULE_DIRECTION_OPTIONS).not.toContain("BOTH")
  })

  it("starts a new rule on sales, not on all directions", () => {
    // Widening a rule's scope by default is a money-affecting decision; adding the option is not a reason to
    // make it the default (agent-022's review of #1836).
    expect(RULE_DIRECTION_DEFAULT).toBe("SALES")
    expect(RULE_DIRECTION_OPTIONS).toContain(RULE_DIRECTION_DEFAULT)
    expect(RULE_DIRECTION_OPTIONS[0]).toBe("")
  })

  it("sends null for all directions", () => {
    expect(ruleDirectionPayload("")).toBeNull()
  })

  it("sends a specific direction unchanged", () => {
    expect(ruleDirectionPayload("SALES")).toBe("SALES")
    expect(ruleDirectionPayload("PURCHASES")).toBe("PURCHASES")
    expect(ruleDirectionPayload("PAYROLL")).toBe("PAYROLL")
  })

  it("opens a stored null on all directions", () => {
    expect(ruleDirectionValue(null)).toBe("")
  })

  it("keeps a stored BOTH instead of rewriting it", () => {
    expect(ruleDirectionValue("BOTH")).toBe("BOTH")
    expect(ruleDirectionPayload(ruleDirectionValue("BOTH"))).toBe("BOTH")
  })

  it("offers BOTH only when the rule already carries it", () => {
    expect(ruleDirectionChoices(null)).not.toContain("BOTH")
    expect(ruleDirectionChoices("SALES")).not.toContain("BOTH")
    expect(ruleDirectionChoices("BOTH")).toContain("BOTH")
  })

  it("falls back to all directions for a value it does not know", () => {
    expect(ruleDirectionValue("SOMETHING_ELSE")).toBe("")
  })
})
