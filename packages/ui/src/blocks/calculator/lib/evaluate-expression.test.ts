import { readFileSync } from "node:fs"
import { resolve } from "node:path"

import { describe, expect, it } from "vitest"

import {
  DEFAULT_MAX_DIGITS,
  DEFAULT_MAX_EXPRESSION_LENGTH,
  DEFAULT_MAX_FRACTION_DIGITS,
  evaluateExpression,
} from "./evaluate-expression"

function value(
  expression: string,
  options?: Parameters<typeof evaluateExpression>[1]
) {
  const result = evaluateExpression(expression, options)
  expect(
    result.ok,
    `${expression} should evaluate: ${JSON.stringify(result)}`
  ).toBe(true)
  return result.ok ? result.value : ""
}

function error(
  expression: string,
  options?: Parameters<typeof evaluateExpression>[1]
) {
  const result = evaluateExpression(expression, options)
  expect(
    result.ok,
    `${expression} should be rejected: ${JSON.stringify(result)}`
  ).toBe(false)
  return result.ok ? "ok" : result.error
}

describe("evaluateExpression — grammar and precedence", () => {
  it("adds and subtracts", () => {
    expect(value("2+3")).toBe("5")
    expect(value("2-3")).toBe("-1")
    expect(value("1+2+3+4")).toBe("10")
  })

  it("multiplies and divides", () => {
    expect(value("6*7")).toBe("42")
    expect(value("8/2")).toBe("4")
  })

  it("gives multiplication and division precedence over addition and subtraction", () => {
    expect(value("2+3*4")).toBe("14")
    expect(value("2*3+4")).toBe("10")
    expect(value("10-6/2")).toBe("7")
  })

  it("is left-associative for equal precedence", () => {
    expect(value("10-2-3")).toBe("5")
    expect(value("100/10/2")).toBe("5")
    expect(value("2*3/6")).toBe("1")
  })

  it("handles nested parentheses", () => {
    expect(value("(2+3)*4")).toBe("20")
    expect(value("8/(2+2)")).toBe("2")
    expect(value("((1+2)*(3+4))")).toBe("21")
  })

  it("handles unary signs", () => {
    expect(value("-5+3")).toBe("-2")
    expect(value("-(2+3)")).toBe("-5")
    expect(value("+4")).toBe("4")
    expect(value("--5")).toBe("5")
    expect(value("3*-2")).toBe("-6")
    expect(value("-(2)*(-3)")).toBe("6")
  })

  it("accepts a leading or trailing decimal point", () => {
    expect(value(".5+.5")).toBe("1")
    expect(value("1.+1")).toBe("2")
  })

  it("ignores surrounding whitespace", () => {
    expect(value("  1 + 2 * 3  ")).toBe("7")
  })

  it("requires the whole expression to be consumed", () => {
    expect(error("1 2")).toBe("unexpected-token")
    expect(error("1)")).toBe("unexpected-token")
    expect(error("(1+2))")).toBe("unexpected-token")
  })
})

describe("evaluateExpression — decimal correctness", () => {
  it("is exact for addition and subtraction across scales", () => {
    expect(value("0.1+0.2")).toBe("0.3")
    expect(value("1.10-1.1")).toBe("0")
    expect(value("1.005+0.995")).toBe("2")
    expect(value("0.3-0.1")).toBe("0.2")
  })

  it("is exact for multiplication and normalizes trailing zeros", () => {
    expect(value("2.5*4")).toBe("10")
    expect(value("0.001*1000")).toBe("1")
    expect(value("1.5*1.5")).toBe("2.25")
    expect(value("0.1*0.2")).toBe("0.02")
  })

  it("is exact for finite division", () => {
    expect(value("1/8")).toBe("0.125")
    expect(value("10/4")).toBe("2.5")
    expect(value("100/10")).toBe("10")
  })

  it("rounds repeating division to the configured fractional digits", () => {
    expect(value("1/3")).toBe("0.333333333333")
    expect(value("2/3")).toBe("0.666666666667")
    expect(value("-2/3")).toBe("-0.666666666667")
    expect(value("1/6")).toBe("0.166666666667")
  })

  it("rounds half-up with ties away from zero", () => {
    expect(value("1/2000000000000")).toBe("0.000000000001")
    expect(value("-1/2000000000000")).toBe("-0.000000000001")
  })

  it("honours a maxFractionDigits override", () => {
    expect(value("1/3", { maxFractionDigits: 4 })).toBe("0.3333")
    expect(value("2/3", { maxFractionDigits: 2 })).toBe("0.67")
    expect(value("-2/3", { maxFractionDigits: 2 })).toBe("-0.67")
    expect(value("1/3", { maxFractionDigits: 0 })).toBe("0")
    expect(value("2/3", { maxFractionDigits: 0 })).toBe("1")
  })

  it("normalizes negative zero and zero results", () => {
    expect(value("-0")).toBe("0")
    expect(value("0*-5")).toBe("0")
    expect(value("0/5")).toBe("0")
    expect(value("5-5")).toBe("0")
  })

  it("never emits exponent notation or grouping", () => {
    const result = value("0.000001*0.000001")
    expect(result).toBe("0.000000000001")
    expect(result).not.toMatch(/[eE]/)
    expect(result).not.toMatch(/,/)
  })

  it("keeps exact arithmetic beyond double precision", () => {
    expect(value("0.1+0.7")).toBe("0.8")
    expect(value("123456789012345678901234567890+1")).toBe(
      "123456789012345678901234567891"
    )
    expect(value("99999999999999999999*2")).toBe("199999999999999999998")
  })

  it("does not use binary floating point on the authoritative path", () => {
    const source = readFileSync(
      resolve(
        process.cwd(),
        "src/blocks/calculator/lib/evaluate-expression.ts"
      ),
      "utf8"
    )
    expect(source).not.toMatch(/\beval\s*\(/)
    expect(source).not.toMatch(/\bnew\s+Function\s*\(/)
    expect(source).not.toMatch(/\bFunction\s*\(/)
    expect(source).not.toMatch(/parseFloat|Number\s*\(/)
  })
})

describe("evaluateExpression — errors and bounds", () => {
  it("rejects an empty expression", () => {
    expect(error("")).toBe("empty-expression")
    expect(error("   ")).toBe("empty-expression")
  })

  it("rejects division by zero", () => {
    expect(error("1/0")).toBe("divide-by-zero")
    expect(error("1/(2-2)")).toBe("divide-by-zero")
    expect(error("0/0")).toBe("divide-by-zero")
  })

  it("rejects malformed numbers and invalid characters", () => {
    expect(error("1..2")).toBe("malformed-number")
    expect(error(".")).toBe("malformed-number")
    expect(error("1$2")).toBe("invalid-character")
    expect(error("1e5")).toBe("invalid-character")
    expect(error("١+٢")).toBe("invalid-character")
  })

  it("rejects missing operands and unbalanced parentheses", () => {
    expect(error("1+")).toBe("missing-operand")
    expect(error("*2")).toBe("missing-operand")
    expect(error("()")).toBe("missing-operand")
    expect(error("(1+2")).toBe("unbalanced-parenthesis")
  })

  it("rejects input above the configured bounds", () => {
    expect(error("1".repeat(DEFAULT_MAX_DIGITS + 1))).toBe("number-too-long")
    expect(error("1".repeat(DEFAULT_MAX_EXPRESSION_LENGTH) + "+1")).toBe(
      "expression-too-long"
    )
    expect(error("1".repeat(11), { maxDigits: 10 })).toBe("number-too-long")
    expect(error("1+1", { maxExpressionLength: 2 })).toBe("expression-too-long")
  })

  it("returns a stable typed error rather than throwing", () => {
    const result = evaluateExpression("1/0")
    expect(result).toEqual({ ok: false, error: "divide-by-zero" })
    expect(DEFAULT_MAX_FRACTION_DIGITS).toBe(12)
  })
})
