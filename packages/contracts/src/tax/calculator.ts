import {
  TAX_BPS_DENOMINATOR,
  TAX_DEFAULT_ROUNDING_MODE,
  TAX_MAX_AMOUNT_MINOR,
  TAX_MAX_BRACKETS,
  TAX_MAX_COMPONENTS_PER_LINE,
  TAX_MAX_LINES_PER_DOCUMENT,
  TAX_RATE_BPS_MAX,
  TAX_RATE_BPS_MIN,
  type TaxBehavior,
  type TaxComponentBase,
  type TaxRoundingMode,
  type TaxWithholdingBase,
} from "./constants.js"
import { TaxErrorCode } from "./errors.js"

/**
 * Pure tax calculator shared by the server and the web preview (T7, T8). No I/O, no floats,
 * no Date, no DB. Amounts are bigint minor units in the organization currency, rates are
 * integer basis points. Rates are inputs (data); nothing statutory lives in this file (T4).
 *
 * Rounding is half up on integers, and symmetric for negatives (half away from zero), so a
 * credit note (the negated lines) reverses the original tax exactly (T9).
 */

export type TaxResult<T> = { ok: true; value: T } | { ok: false; code: TaxErrorCode }
const ok = <T>(value: T): TaxResult<T> => ({ ok: true, value })
const fail = <T>(code: TaxErrorCode): TaxResult<T> => ({ ok: false, code })

/* ---------- integer helpers ---------- */

const abs = (n: bigint): bigint => (n < 0n ? -n : n)

/** `num / den` rounded half away from zero. `den` must be positive. */
export function roundDiv(num: bigint, den: bigint): bigint {
  if (den <= 0n) throw new RangeError("roundDiv: denominator must be positive")
  const q = abs(num)
  const r = (q * 2n + den) / (den * 2n)
  return num < 0n ? -r : r
}

const inBounds = (n: bigint): boolean => abs(n) <= TAX_MAX_AMOUNT_MINOR

/* ---------- types ---------- */

/** One tax component of a line. A tax code is one component, a tax group expands to several, in order. */
export type TaxComponentInput = {
  taxCodeId: string
  behavior: TaxBehavior
  rateBps: number
  /** Group members only. Default `NET`. `NET_PLUS_PREVIOUS` compounds on earlier tax-bearing components. */
  base?: TaxComponentBase
  /** `WITHHELD` only. Default `NET`. */
  withholdingBase?: TaxWithholdingBase
}

export type TaxLineInput = {
  lineId: string
  /** Net amount, or gross when any component is `INCLUDED`. Negative for returns and credit notes. */
  amountMinor: bigint
  components: readonly TaxComponentInput[]
}

export type TaxCalcInput = {
  lines: readonly TaxLineInput[]
  roundingMode?: TaxRoundingMode
}

export type TaxComponentResult = {
  taxCodeId: string
  behavior: TaxBehavior
  rateBps: number
  baseMinor: bigint
  taxMinor: bigint
}

export type TaxLineResult = {
  lineId: string
  netMinor: bigint
  /** Sum of `ADDED` and `INCLUDED` components. Withholding is not part of it. */
  taxMinor: bigint
  grossMinor: bigint
  withheldMinor: bigint
  components: TaxComponentResult[]
}

export type TaxCodeTotal = {
  taxCodeId: string
  behavior: TaxBehavior
  baseMinor: bigint
  taxMinor: bigint
}

export type TaxCalcOutput = {
  lines: TaxLineResult[]
  totals: {
    netMinor: bigint
    taxMinor: bigint
    grossMinor: bigint
    withheldMinor: bigint
    /** `grossMinor - withheldMinor`. Withholding never changes the document total (T11). */
    netDueMinor: bigint
  }
  byCode: TaxCodeTotal[]
}

/* ---------- validation ---------- */

const bearsTax = (b: TaxBehavior): boolean => b === "ADDED" || b === "INCLUDED"

function validate(input: TaxCalcInput): TaxErrorCode | null {
  if (input.lines.length === 0) return TaxErrorCode.TAX_CALC_NO_LINES
  if (input.lines.length > TAX_MAX_LINES_PER_DOCUMENT) return TaxErrorCode.TAX_CALC_TOO_MANY_LINES
  for (const line of input.lines) {
    if (!inBounds(line.amountMinor)) return TaxErrorCode.TAX_CALC_AMOUNT_OUT_OF_BOUNDS
    if (line.components.length === 0) return TaxErrorCode.TAX_CALC_NO_COMPONENTS
    if (line.components.length > TAX_MAX_COMPONENTS_PER_LINE)
      return TaxErrorCode.TAX_CALC_TOO_MANY_COMPONENTS
    let added = false
    let included = false
    for (const c of line.components) {
      if (
        !Number.isInteger(c.rateBps) ||
        c.rateBps < TAX_RATE_BPS_MIN ||
        c.rateBps > TAX_RATE_BPS_MAX
      )
        return TaxErrorCode.TAX_CALC_INVALID_RATE
      if ((c.behavior === "EXEMPT" || c.behavior === "ZERO_RATED") && c.rateBps !== 0)
        return TaxErrorCode.TAX_CALC_INVALID_RATE
      if (c.behavior === "ADDED") added = true
      if (c.behavior === "INCLUDED") included = true
      if (c.base !== undefined && c.base !== "NET" && c.base !== "NET_PLUS_PREVIOUS")
        return TaxErrorCode.TAX_CALC_INVALID_BASE
      if (
        c.withholdingBase !== undefined &&
        c.withholdingBase !== "NET" &&
        c.withholdingBase !== "GROSS"
      )
        return TaxErrorCode.TAX_CALC_INVALID_BASE
    }
    // A line is priced either exclusive or inclusive, never both.
    if (added && included) return TaxErrorCode.TAX_CALC_MIXED_BEHAVIOR
  }
  return null
}

/* ---------- calculation ---------- */

type LineState = {
  input: TaxLineInput
  inclusive: boolean
  net: bigint
  gross: bigint
  comps: TaxComponentResult[]
}

/** Index of the entry with the largest absolute base, first one on a tie. */
function largestIndex(bases: readonly bigint[]): number {
  let best = 0
  for (let i = 1; i < bases.length; i++) {
    const cur = bases[i]
    const top = bases[best]
    if (cur !== undefined && top !== undefined && abs(cur) > abs(top)) best = i
  }
  return best
}

/**
 * Inclusive line: `net = gross / (1 + sum of component ratios)` computed on an exact rational,
 * then each component is computed on the net and the residual is moved to the largest
 * component so that net + tax equals the entered gross exactly.
 */
function solveInclusive(state: LineState): void {
  const comps = state.input.components
  const included = comps.filter((c) => c.behavior === "INCLUDED")
  const n = included.length
  const scale = TAX_BPS_DENOMINATOR ** BigInt(n)
  // S = total tax ratio as an integer numerator over `scale`.
  let s = 0n
  for (const c of included) {
    const r = BigInt(c.rateBps)
    const t = c.base === "NET_PLUS_PREVIOUS" ? ((scale + s) * r) / TAX_BPS_DENOMINATOR : (r * scale) / TAX_BPS_DENOMINATOR
    s += t
  }
  const gross = state.input.amountMinor
  const net = roundDiv(gross * scale, scale + s)
  state.net = net
  state.gross = gross

  let previous = 0n
  const taxes: bigint[] = []
  for (const c of comps) {
    if (c.behavior === "INCLUDED") {
      const base = c.base === "NET_PLUS_PREVIOUS" ? net + previous : net
      const tax = roundDiv(base * BigInt(c.rateBps), TAX_BPS_DENOMINATOR)
      previous += tax
      taxes.push(tax)
      state.comps.push({ taxCodeId: c.taxCodeId, behavior: c.behavior, rateBps: c.rateBps, baseMinor: base, taxMinor: tax })
    } else {
      state.comps.push({ taxCodeId: c.taxCodeId, behavior: c.behavior, rateBps: c.rateBps, baseMinor: net, taxMinor: 0n })
    }
  }
  const residual = gross - net - previous
  if (residual !== 0n) {
    const idx = state.comps.findIndex((_, i) => comps[i]?.behavior === "INCLUDED")
    const bearing = state.comps
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => r.behavior === "INCLUDED")
    const pick = bearing[largestIndex(bearing.map(({ r }) => abs(r.taxMinor)))]
    const target = pick ? state.comps[pick.i] : state.comps[idx]
    if (target) target.taxMinor += residual
  }
}

function adjustPerDocument(
  states: readonly LineState[],
  level: number,
  behavior: "ADDED" | "WITHHELD",
): void {
  const groups = new Map<string, TaxComponentResult[]>()
  for (const st of states) {
    if (st.inclusive && behavior === "ADDED") continue
    const comp = st.comps[level]
    if (!comp || comp.behavior !== behavior) continue
    const list = groups.get(comp.taxCodeId) ?? []
    list.push(comp)
    groups.set(comp.taxCodeId, list)
  }
  for (const list of groups.values()) {
    if (list.length < 2) continue
    let numerator = 0n
    let rounded = 0n
    for (const c of list) {
      numerator += c.baseMinor * BigInt(c.rateBps)
      rounded += c.taxMinor
    }
    const residual = roundDiv(numerator, TAX_BPS_DENOMINATOR) - rounded
    if (residual === 0n) continue
    const target = list[largestIndex(list.map((c) => c.baseMinor))]
    if (target) target.taxMinor += residual
  }
}

export function calculateTax(input: TaxCalcInput): TaxResult<TaxCalcOutput> {
  const invalid = validate(input)
  if (invalid) return fail(invalid)
  const mode = input.roundingMode ?? TAX_DEFAULT_ROUNDING_MODE
  const perDocument = mode === "PER_DOCUMENT"

  const states: LineState[] = input.lines.map((line) => ({
    input: line,
    inclusive: line.components.some((c) => c.behavior === "INCLUDED"),
    net: line.amountMinor,
    gross: line.amountMinor,
    comps: [],
  }))

  // Inclusive lines are solved first: their tax is the remainder of the entered gross.
  for (const st of states) if (st.inclusive) solveInclusive(st)

  const maxLevel = Math.max(...input.lines.map((l) => l.components.length))

  // Exclusive lines: tax-bearing, exempt and zero-rated components, in component order.
  for (let k = 0; k < maxLevel; k++) {
    for (const st of states) {
      if (st.inclusive) continue
      const c = st.input.components[k]
      if (!c || c.behavior === "WITHHELD") continue
      if (c.behavior === "ADDED") {
        let previous = 0n
        for (let j = 0; j < k; j++) {
          const p = st.comps[j]
          if (p && p.behavior === "ADDED") previous += p.taxMinor
        }
        const base = c.base === "NET_PLUS_PREVIOUS" ? st.net + previous : st.net
        const tax = roundDiv(base * BigInt(c.rateBps), TAX_BPS_DENOMINATOR)
        st.comps[k] = { taxCodeId: c.taxCodeId, behavior: c.behavior, rateBps: c.rateBps, baseMinor: base, taxMinor: tax }
      } else {
        st.comps[k] = { taxCodeId: c.taxCodeId, behavior: c.behavior, rateBps: c.rateBps, baseMinor: st.net, taxMinor: 0n }
      }
    }
    if (perDocument) adjustPerDocument(states, k, "ADDED")
  }

  for (const st of states) {
    if (st.inclusive) continue
    let tax = 0n
    for (const comp of st.comps) if (comp && bearsTax(comp.behavior)) tax += comp.taxMinor
    st.gross = st.net + tax
  }

  // Withholding: never added to the total, computed on net or gross.
  for (let k = 0; k < maxLevel; k++) {
    for (const st of states) {
      const c = st.input.components[k]
      if (!c || c.behavior !== "WITHHELD") continue
      const base = c.withholdingBase === "GROSS" ? st.gross : st.net
      st.comps[k] = {
        taxCodeId: c.taxCodeId,
        behavior: c.behavior,
        rateBps: c.rateBps,
        baseMinor: base,
        taxMinor: roundDiv(base * BigInt(c.rateBps), TAX_BPS_DENOMINATOR),
      }
    }
    if (perDocument) adjustPerDocument(states, k, "WITHHELD")
  }

  const lines: TaxLineResult[] = []
  const byCode = new Map<string, TaxCodeTotal>()
  const totals = { netMinor: 0n, taxMinor: 0n, grossMinor: 0n, withheldMinor: 0n, netDueMinor: 0n }
  for (const st of states) {
    let tax = 0n
    let withheld = 0n
    const comps: TaxComponentResult[] = []
    for (const comp of st.comps) {
      if (!comp) continue
      comps.push(comp)
      if (bearsTax(comp.behavior)) tax += comp.taxMinor
      if (comp.behavior === "WITHHELD") withheld += comp.taxMinor
      const key = `${comp.taxCodeId}|${comp.behavior}`
      const cur = byCode.get(key) ?? { taxCodeId: comp.taxCodeId, behavior: comp.behavior, baseMinor: 0n, taxMinor: 0n }
      cur.baseMinor += comp.baseMinor
      cur.taxMinor += comp.taxMinor
      byCode.set(key, cur)
    }
    const values = [st.net, tax, st.gross, withheld]
    if (!values.every(inBounds)) return fail(TaxErrorCode.TAX_CALC_AMOUNT_OUT_OF_BOUNDS)
    lines.push({ lineId: st.input.lineId, netMinor: st.net, taxMinor: tax, grossMinor: st.gross, withheldMinor: withheld, components: comps })
    totals.netMinor += st.net
    totals.taxMinor += tax
    totals.grossMinor += st.gross
    totals.withheldMinor += withheld
  }
  totals.netDueMinor = totals.grossMinor - totals.withheldMinor
  if (!Object.values(totals).every(inBounds)) return fail(TaxErrorCode.TAX_CALC_AMOUNT_OUT_OF_BOUNDS)
  return ok({ lines, totals, byCode: [...byCode.values()] })
}

/* ---------- progressive brackets ---------- */

/** One bracket. `upperMinor` null means open ended. `fixedMinor` is added once the bracket is reached. */
export type TaxBracketInput = {
  lowerMinor: bigint
  upperMinor: bigint | null
  rateBps: number
  fixedMinor?: bigint
}

/**
 * Period scale: `annualFactor` periods per year, for example a monthly base is 12 over 1.
 * Annualization, exemption and relief are parameters of the bracket set, never code (T4).
 */
export type TaxProgressiveOptions = {
  annualizeNumerator?: bigint
  annualizeDenominator?: bigint
  exemptionMinor?: bigint
  reliefMinor?: bigint
}

export type TaxBracketResult = {
  index: number
  lowerMinor: bigint
  upperMinor: bigint | null
  sliceMinor: bigint
  rateBps: number
  taxMinor: bigint
}

export type TaxProgressiveOutput = {
  /** Base for the stated period, before annualization. */
  baseMinor: bigint
  annualBaseMinor: bigint
  annualTaxableMinor: bigint
  brackets: TaxBracketResult[]
  annualTaxMinor: bigint
  /** Tax for the stated period, after annual relief and scaling back. Never negative. */
  taxMinor: bigint
}

function validBrackets(brackets: readonly TaxBracketInput[]): boolean {
  if (brackets.length === 0 || brackets.length > TAX_MAX_BRACKETS) return false
  let expectedLower = 0n
  for (let i = 0; i < brackets.length; i++) {
    const b = brackets[i]
    if (!b) return false
    if (b.lowerMinor !== expectedLower) return false
    if (!Number.isInteger(b.rateBps) || b.rateBps < TAX_RATE_BPS_MIN || b.rateBps > TAX_RATE_BPS_MAX) return false
    if (b.fixedMinor !== undefined && b.fixedMinor < 0n) return false
    if (b.upperMinor === null) {
      if (i !== brackets.length - 1) return false
    } else {
      if (b.upperMinor <= b.lowerMinor) return false
      expectedLower = b.upperMinor
    }
  }
  return true
}

export function calcProgressive(
  baseMinor: bigint,
  brackets: readonly TaxBracketInput[],
  options: TaxProgressiveOptions = {},
): TaxResult<TaxProgressiveOutput> {
  const num = options.annualizeNumerator ?? 1n
  const den = options.annualizeDenominator ?? 1n
  if (num <= 0n || den <= 0n) return fail(TaxErrorCode.TAX_CALC_INVALID_PERIOD_SCALE)
  if (!validBrackets(brackets)) return fail(TaxErrorCode.TAX_CALC_INVALID_BRACKETS)
  const exemption = options.exemptionMinor ?? 0n
  const relief = options.reliefMinor ?? 0n
  if (exemption < 0n || relief < 0n || baseMinor < 0n) return fail(TaxErrorCode.TAX_CALC_AMOUNT_OUT_OF_BOUNDS)
  if (!inBounds(baseMinor) || !inBounds(exemption) || !inBounds(relief)) return fail(TaxErrorCode.TAX_CALC_AMOUNT_OUT_OF_BOUNDS)

  const annualBase = roundDiv(baseMinor * num, den)
  const taxable = annualBase > exemption ? annualBase - exemption : 0n
  const results: TaxBracketResult[] = []
  let annualTax = 0n
  brackets.forEach((b, index) => {
    const upper = b.upperMinor === null || taxable < b.upperMinor ? taxable : b.upperMinor
    const slice = upper > b.lowerMinor ? upper - b.lowerMinor : 0n
    const tax = slice > 0n ? roundDiv(slice * BigInt(b.rateBps), TAX_BPS_DENOMINATOR) + (b.fixedMinor ?? 0n) : 0n
    annualTax += tax
    results.push({ index, lowerMinor: b.lowerMinor, upperMinor: b.upperMinor, sliceMinor: slice, rateBps: b.rateBps, taxMinor: tax })
  })
  const afterRelief = annualTax > relief ? annualTax - relief : 0n
  const periodTax = roundDiv(afterRelief * den, num)
  if (!inBounds(periodTax) || !inBounds(annualTax)) return fail(TaxErrorCode.TAX_CALC_AMOUNT_OUT_OF_BOUNDS)
  return ok({
    baseMinor,
    annualBaseMinor: annualBase,
    annualTaxableMinor: taxable,
    brackets: results,
    annualTaxMinor: annualTax,
    taxMinor: periodTax,
  })
}
