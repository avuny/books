/**
 * Decimal expression evaluator for the shared numeric calculator.
 *
 * Contract: docs/ui/numeric-calculator/SPEC.md §3.
 * No `eval`, no `Function`, no binary floating point on the authoritative path.
 * Values are exact decimal coefficients (BigInt) with an explicit scale.
 */

export type EvaluateExpressionErrorCode =
  | "empty-expression"
  | "invalid-character"
  | "malformed-number"
  | "unexpected-token"
  | "missing-operand"
  | "unbalanced-parenthesis"
  | "divide-by-zero"
  | "expression-too-long"
  | "number-too-long"

export type EvaluateExpressionResult =
  | { ok: true; value: string }
  | { ok: false; error: EvaluateExpressionErrorCode }

export type EvaluateExpressionOptions = {
  /** Fractional digits kept when a division repeats. Default 12. */
  maxFractionDigits?: number
  /** Longest accepted expression, in characters. Default 200. */
  maxExpressionLength?: number
  /** Longest accepted numeric literal, in digits. Default 40. */
  maxDigits?: number
}

/**
 * SPEC.md §8 lists the rounding rule, the ASCII/LTR expression syntax and the
 * exclusion of percentage as proposals for the owner. These constants are the
 * proposed values, kept in one place so a ruling changes a number and its test
 * expectations, not the evaluator.
 */
export const DEFAULT_MAX_FRACTION_DIGITS = 12
export const DEFAULT_MAX_EXPRESSION_LENGTH = 200
export const DEFAULT_MAX_DIGITS = 40

type Decimal = { coeff: bigint; scale: number }

type Token =
  | { type: "number"; value: Decimal }
  | { type: "operator"; value: "+" | "-" | "*" | "/" }
  | { type: "open" }
  | { type: "close" }

type TokenizeResult =
  | { ok: true; tokens: Token[] }
  | { ok: false; error: EvaluateExpressionErrorCode }

const DIGIT = /[0-9]/
const OPERATORS = new Set(["+", "-", "*", "/"])

function tokenize(expression: string, maxDigits: number): TokenizeResult {
  const tokens: Token[] = []
  let index = 0

  while (index < expression.length) {
    const char = expression[index]

    if (char === " " || char === "\t" || char === "\n" || char === "\r") {
      index += 1
      continue
    }

    if (OPERATORS.has(char)) {
      tokens.push({ type: "operator", value: char as "+" | "-" | "*" | "/" })
      index += 1
      continue
    }

    if (char === "(") {
      tokens.push({ type: "open" })
      index += 1
      continue
    }

    if (char === ")") {
      tokens.push({ type: "close" })
      index += 1
      continue
    }

    if (DIGIT.test(char) || char === ".") {
      let integerPart = ""
      let fractionPart = ""
      let seenPoint = false

      while (index < expression.length) {
        const digitChar = expression[index]
        if (DIGIT.test(digitChar)) {
          if (seenPoint) {
            fractionPart += digitChar
          } else {
            integerPart += digitChar
          }
          index += 1
          continue
        }
        if (digitChar === ".") {
          if (seenPoint) {
            return { ok: false, error: "malformed-number" }
          }
          seenPoint = true
          index += 1
          continue
        }
        break
      }

      const digitCount = integerPart.length + fractionPart.length
      if (digitCount === 0) {
        return { ok: false, error: "malformed-number" }
      }
      if (digitCount > maxDigits) {
        return { ok: false, error: "number-too-long" }
      }

      tokens.push({
        type: "number",
        value: {
          coeff: BigInt(`${integerPart || "0"}${fractionPart}`),
          scale: fractionPart.length,
        },
      })
      continue
    }

    return { ok: false, error: "invalid-character" }
  }

  return { ok: true, tokens }
}

function pow10(exponent: number): bigint {
  return 10n ** BigInt(exponent)
}

function abs(value: bigint): bigint {
  return value < 0n ? -value : value
}

function rescale(value: Decimal, scale: number): bigint {
  return value.coeff * pow10(scale - value.scale)
}

function addDecimals(
  left: Decimal,
  right: Decimal,
  subtract: boolean
): Decimal {
  const scale = Math.max(left.scale, right.scale)
  const leftCoeff = rescale(left, scale)
  const rightCoeff = rescale(right, scale)
  return {
    coeff: subtract ? leftCoeff - rightCoeff : leftCoeff + rightCoeff,
    scale,
  }
}

function multiplyDecimals(left: Decimal, right: Decimal): Decimal {
  return {
    coeff: left.coeff * right.coeff,
    scale: left.scale + right.scale,
  }
}

/**
 * Half-up rounding with ties away from zero, at `maxFractionDigits`.
 * Returns null when the divisor is zero.
 */
function divideDecimals(
  left: Decimal,
  right: Decimal,
  maxFractionDigits: number
): Decimal | null {
  if (right.coeff === 0n) {
    return null
  }

  const numerator = abs(left.coeff) * pow10(right.scale + maxFractionDigits)
  const denominator = abs(right.coeff) * pow10(left.scale)
  const negative = left.coeff < 0n !== right.coeff < 0n

  let quotient = numerator / denominator
  const remainder = numerator % denominator
  if (remainder * 2n >= denominator) {
    quotient += 1n
  }

  return { coeff: negative ? -quotient : quotient, scale: maxFractionDigits }
}

/** Canonical plain decimal string: no grouping, no exponent, no trailing zeros, no -0. */
export function serializeDecimal(value: Decimal): string {
  const negative = value.coeff < 0n
  let digits = abs(value.coeff).toString()

  if (value.scale > 0) {
    if (digits.length <= value.scale) {
      digits = digits.padStart(value.scale + 1, "0")
    }
    const cut = digits.length - value.scale
    digits = `${digits.slice(0, cut)}.${digits.slice(cut)}`
    digits = digits.replace(/0+$/, "").replace(/\.$/, "")
  }

  digits = digits.replace(/^0+(?=\d)/, "")

  if (digits === "" || /^0(\.0*)?$/.test(digits)) {
    return "0"
  }

  return negative ? `-${digits}` : digits
}

type ParseState = {
  tokens: Token[]
  index: number
}

type ParseResult =
  | { ok: true; value: Decimal }
  | { ok: false; error: EvaluateExpressionErrorCode }

function parseExpression(
  state: ParseState,
  maxFractionDigits: number
): ParseResult {
  const first = parseTerm(state, maxFractionDigits)
  if (!first.ok) {
    return first
  }

  let value = first.value
  for (;;) {
    const token = state.tokens[state.index]
    if (
      !token ||
      token.type !== "operator" ||
      (token.value !== "+" && token.value !== "-")
    ) {
      return { ok: true, value }
    }
    state.index += 1
    const next = parseTerm(state, maxFractionDigits)
    if (!next.ok) {
      return next
    }
    value = addDecimals(value, next.value, token.value === "-")
  }
}

function parseTerm(state: ParseState, maxFractionDigits: number): ParseResult {
  const first = parseFactor(state, maxFractionDigits)
  if (!first.ok) {
    return first
  }

  let value = first.value
  for (;;) {
    const token = state.tokens[state.index]
    if (
      !token ||
      token.type !== "operator" ||
      (token.value !== "*" && token.value !== "/")
    ) {
      return { ok: true, value }
    }
    state.index += 1
    const next = parseFactor(state, maxFractionDigits)
    if (!next.ok) {
      return next
    }
    if (token.value === "*") {
      value = multiplyDecimals(value, next.value)
      continue
    }
    const quotient = divideDecimals(value, next.value, maxFractionDigits)
    if (!quotient) {
      return { ok: false, error: "divide-by-zero" }
    }
    value = quotient
  }
}

function parseFactor(
  state: ParseState,
  maxFractionDigits: number
): ParseResult {
  let negative = false
  for (;;) {
    const token = state.tokens[state.index]
    if (
      !token ||
      token.type !== "operator" ||
      (token.value !== "+" && token.value !== "-")
    ) {
      break
    }
    if (token.value === "-") {
      negative = !negative
    }
    state.index += 1
  }

  const primary = parsePrimary(state, maxFractionDigits)
  if (!primary.ok) {
    return primary
  }
  if (!negative) {
    return primary
  }
  return {
    ok: true,
    value: { coeff: -primary.value.coeff, scale: primary.value.scale },
  }
}

function parsePrimary(
  state: ParseState,
  maxFractionDigits: number
): ParseResult {
  const token = state.tokens[state.index]
  if (!token) {
    return { ok: false, error: "missing-operand" }
  }

  if (token.type === "number") {
    state.index += 1
    return { ok: true, value: token.value }
  }

  if (token.type === "open") {
    state.index += 1
    const inner = parseExpression(state, maxFractionDigits)
    if (!inner.ok) {
      return inner
    }
    const close = state.tokens[state.index]
    if (!close) {
      return { ok: false, error: "unbalanced-parenthesis" }
    }
    if (close.type !== "close") {
      return { ok: false, error: "unexpected-token" }
    }
    state.index += 1
    return inner
  }

  return { ok: false, error: "missing-operand" }
}

export function evaluateExpression(
  expression: string,
  options: EvaluateExpressionOptions = {}
): EvaluateExpressionResult {
  const maxFractionDigits =
    options.maxFractionDigits ?? DEFAULT_MAX_FRACTION_DIGITS
  const maxExpressionLength =
    options.maxExpressionLength ?? DEFAULT_MAX_EXPRESSION_LENGTH
  const maxDigits = options.maxDigits ?? DEFAULT_MAX_DIGITS

  if (!Number.isInteger(maxFractionDigits) || maxFractionDigits < 0) {
    throw new Error("maxFractionDigits must be a non-negative integer")
  }

  if (expression.trim() === "") {
    return { ok: false, error: "empty-expression" }
  }

  if (expression.length > maxExpressionLength) {
    return { ok: false, error: "expression-too-long" }
  }

  const tokenized = tokenize(expression, maxDigits)
  if (!tokenized.ok) {
    return { ok: false, error: tokenized.error }
  }

  const state: ParseState = { tokens: tokenized.tokens, index: 0 }
  const parsed = parseExpression(state, maxFractionDigits)
  if (!parsed.ok) {
    return { ok: false, error: parsed.error }
  }

  if (state.index !== state.tokens.length) {
    return { ok: false, error: "unexpected-token" }
  }

  return { ok: true, value: serializeDecimal(parsed.value) }
}
