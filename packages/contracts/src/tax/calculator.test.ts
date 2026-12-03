import { describe, expect, it } from "vitest"
import {
  calcProgressive,
  calculateTax,
  roundDiv,
  type TaxCalcInput,
  type TaxCalcOutput,
  type TaxComponentInput,
} from "./calculator.js"
import { TAX_MAX_AMOUNT_MINOR } from "./constants.js"
import { TaxErrorCode } from "./errors.js"

/** TEST fixtures only. These are not statutory figures (T4). */
const TEST_RATE_10 = 1000
const TEST_RATE_5 = 500
const TEST_RATE_3 = 300
const TEST_RATE_1_5 = 150

const added = (id: string, rateBps: number, base?: "NET" | "NET_PLUS_PREVIOUS"): TaxComponentInput => ({
  taxCodeId: id,
  behavior: "ADDED",
  rateBps,
  ...(base ? { base } : {}),
})
const included = (id: string, rateBps: number, base?: "NET" | "NET_PLUS_PREVIOUS"): TaxComponentInput => ({
  taxCodeId: id,
  behavior: "INCLUDED",
  rateBps,
  ...(base ? { base } : {}),
})
const withheld = (id: string, rateBps: number, withholdingBase?: "NET" | "GROSS"): TaxComponentInput => ({
  taxCodeId: id,
  behavior: "WITHHELD",
  rateBps,
  ...(withholdingBase ? { withholdingBase } : {}),
})

const run = (input: TaxCalcInput): TaxCalcOutput => {
  const r = calculateTax(input)
  if (!r.ok) throw new Error(`unexpected ${r.code}`)
  return r.value
}
const code = (input: TaxCalcInput) => {
  const r = calculateTax(input)
  return r.ok ? null : r.code
}

describe("roundDiv", () => {
  it("rounds half away from zero", () => {
    expect(roundDiv(5n, 10n)).toBe(1n)
    expect(roundDiv(4n, 10n)).toBe(0n)
    expect(roundDiv(-5n, 10n)).toBe(-1n)
    expect(roundDiv(-4n, 10n)).toBe(0n)
    expect(roundDiv(15n, 10n)).toBe(2n)
    expect(roundDiv(-15n, 10n)).toBe(-2n)
  })
  it("refuses a non-positive denominator", () => {
    expect(() => roundDiv(1n, 0n)).toThrow(RangeError)
  })
})

describe("exclusive", () => {
  it("adds tax on net", () => {
    const out = run({ lines: [{ lineId: "a", amountMinor: 10000n, components: [added("V", TEST_RATE_10)] }] })
    expect(out.totals).toEqual({ netMinor: 10000n, taxMinor: 1000n, grossMinor: 11000n, withheldMinor: 0n, netDueMinor: 11000n })
  })
  it("rounds half up per line by default", () => {
    // 1005 x 10% = 100.5 -> 101 per line
    const out = run({
      lines: [
        { lineId: "a", amountMinor: 1005n, components: [added("V", TEST_RATE_10)] },
        { lineId: "b", amountMinor: 1005n, components: [added("V", TEST_RATE_10)] },
      ],
    })
    expect(out.lines.map((l) => l.taxMinor)).toEqual([101n, 101n])
    expect(out.totals.taxMinor).toBe(202n)
  })
  it("handles zero rate and zero amount", () => {
    const out = run({ lines: [{ lineId: "a", amountMinor: 0n, components: [added("V", TEST_RATE_10)] }] })
    expect(out.totals.grossMinor).toBe(0n)
  })
})

describe("inclusive", () => {
  it("splits gross into net and tax with an exact remainder", () => {
    const out = run({ lines: [{ lineId: "a", amountMinor: 11000n, components: [included("V", TEST_RATE_10)] }] })
    expect(out.lines[0]).toMatchObject({ netMinor: 10000n, taxMinor: 1000n, grossMinor: 11000n })
  })
  it("keeps net + tax equal to gross on awkward amounts", () => {
    for (const gross of [1n, 7n, 99n, 101n, 1234567n]) {
      const out = run({ lines: [{ lineId: "a", amountMinor: gross, components: [included("V", TEST_RATE_10)] }] })
      const l = out.lines[0]
      expect(l?.netMinor).toBeDefined()
      expect((l?.netMinor ?? 0n) + (l?.taxMinor ?? 0n)).toBe(gross)
    }
  })
  it("solves a compound inclusive group", () => {
    // factor = 1.05 x 1.10 style: first 5% on net, second 10% on net plus previous
    const out = run({
      lines: [
        {
          lineId: "a",
          amountMinor: 11550n,
          components: [included("T", TEST_RATE_5), included("V", TEST_RATE_10, "NET_PLUS_PREVIOUS")],
        },
      ],
    })
    const l = out.lines[0]
    expect(l?.netMinor).toBe(10000n)
    expect(l?.components.map((c) => c.taxMinor)).toEqual([500n, 1050n])
    expect(l?.grossMinor).toBe(11550n)
  })
})

describe("group", () => {
  it("applies NET components on the same base and sums them", () => {
    const out = run({
      lines: [{ lineId: "a", amountMinor: 10000n, components: [added("V", TEST_RATE_10), added("T", TEST_RATE_5)] }],
    })
    expect(out.lines[0]?.components.map((c) => c.baseMinor)).toEqual([10000n, 10000n])
    expect(out.lines[0]?.taxMinor).toBe(1500n)
  })
  it("compounds NET_PLUS_PREVIOUS", () => {
    const out = run({
      lines: [
        { lineId: "a", amountMinor: 10000n, components: [added("T", TEST_RATE_5), added("V", TEST_RATE_10, "NET_PLUS_PREVIOUS")] },
      ],
    })
    expect(out.lines[0]?.components.map((c) => [c.baseMinor, c.taxMinor])).toEqual([
      [10000n, 500n],
      [10500n, 1050n],
    ])
    expect(out.totals.grossMinor).toBe(11550n)
  })
  it("totals per code", () => {
    const out = run({
      lines: [
        { lineId: "a", amountMinor: 10000n, components: [added("V", TEST_RATE_10)] },
        { lineId: "b", amountMinor: 2000n, components: [added("V", TEST_RATE_10)] },
      ],
    })
    expect(out.byCode).toEqual([{ taxCodeId: "V", behavior: "ADDED", baseMinor: 12000n, taxMinor: 1200n }])
  })
})

describe("withholding", () => {
  it("is not added to the total and reduces net due (T11)", () => {
    const out = run({
      lines: [{ lineId: "a", amountMinor: 10000n, components: [added("V", TEST_RATE_10), withheld("W", TEST_RATE_1_5)] }],
    })
    expect(out.totals).toEqual({ netMinor: 10000n, taxMinor: 1000n, grossMinor: 11000n, withheldMinor: 150n, netDueMinor: 10850n })
  })
  it("can use gross as its base", () => {
    const out = run({
      lines: [{ lineId: "a", amountMinor: 10000n, components: [added("V", TEST_RATE_10), withheld("W", TEST_RATE_5, "GROSS")] }],
    })
    expect(out.lines[0]?.withheldMinor).toBe(550n)
  })
  it("works on an inclusive line", () => {
    const out = run({
      lines: [{ lineId: "a", amountMinor: 11000n, components: [included("V", TEST_RATE_10), withheld("W", TEST_RATE_5)] }],
    })
    expect(out.lines[0]).toMatchObject({ netMinor: 10000n, withheldMinor: 500n, grossMinor: 11000n })
    expect(out.totals.netDueMinor).toBe(10500n)
  })
})

describe("exempt and zero rated", () => {
  it("records the code with zero tax", () => {
    const out = run({
      lines: [
        { lineId: "a", amountMinor: 500n, components: [{ taxCodeId: "E", behavior: "EXEMPT", rateBps: 0 }] },
        { lineId: "b", amountMinor: 700n, components: [{ taxCodeId: "Z", behavior: "ZERO_RATED", rateBps: 0 }] },
      ],
    })
    expect(out.totals.taxMinor).toBe(0n)
    expect(out.byCode.map((c) => c.taxCodeId)).toEqual(["E", "Z"])
  })
  it("refuses a rate on an exempt component", () => {
    expect(code({ lines: [{ lineId: "a", amountMinor: 1n, components: [{ taxCodeId: "E", behavior: "EXEMPT", rateBps: 1 }] }] })).toBe(
      TaxErrorCode.TAX_CALC_INVALID_RATE,
    )
  })
})

describe("rounding policy", () => {
  const three = (mode: "PER_LINE" | "PER_DOCUMENT"): TaxCalcInput => ({
    roundingMode: mode,
    lines: ["a", "b", "c"].map((id) => ({ lineId: id, amountMinor: 1005n, components: [added("V", TEST_RATE_3)] })),
  })
  it("per line rounds each line", () => {
    // 1005 x 3% = 30.15 -> 30 each
    const out = run(three("PER_LINE"))
    expect(out.totals.taxMinor).toBe(90n)
  })
  it("per document rounds once per code and keeps line taxes equal to the document tax", () => {
    // 3 x 30.15 = 90.45 -> 90, residual 0 here; use a case that differs
    const out = run({
      roundingMode: "PER_DOCUMENT",
      lines: ["a", "b", "c"].map((id) => ({ lineId: id, amountMinor: 1050n, components: [added("V", 150)] })),
    })
    // each 15.75 -> 16 per line (48), per document 47.25 -> 47
    expect(out.totals.taxMinor).toBe(47n)
    expect(out.lines.reduce((s, l) => s + l.taxMinor, 0n)).toBe(47n)
    const perLine = run({
      lines: ["a", "b", "c"].map((id) => ({ lineId: id, amountMinor: 1050n, components: [added("V", 150)] })),
    })
    expect(perLine.totals.taxMinor).toBe(48n)
  })
  it("assigns the residual to the largest line", () => {
    const out = run({
      roundingMode: "PER_DOCUMENT",
      lines: [
        { lineId: "small", amountMinor: 1050n, components: [added("V", 150)] },
        { lineId: "large", amountMinor: 9050n, components: [added("V", 150)] },
        { lineId: "small2", amountMinor: 1050n, components: [added("V", 150)] },
      ],
    })
    // numerator = 11150 x 150 = 1672500 -> 167.25 -> 167; per line 16 + 136 + 16 = 168 (15.75, 135.75, 15.75)
    expect(out.totals.taxMinor).toBe(167n)
    expect(out.lines.find((l) => l.lineId === "large")?.taxMinor).toBe(135n)
  })
})

describe("negatives", () => {
  it("negated lines give the negated result in both modes", () => {
    for (const mode of ["PER_LINE", "PER_DOCUMENT"] as const) {
      const lines = [
        { lineId: "a", amountMinor: 1005n, components: [added("V", TEST_RATE_10), withheld("W", TEST_RATE_5)] },
        { lineId: "b", amountMinor: 333n, components: [added("V", TEST_RATE_10), withheld("W", TEST_RATE_5)] },
      ]
      const pos = run({ lines, roundingMode: mode })
      const neg = run({ lines: lines.map((l) => ({ ...l, amountMinor: -l.amountMinor })), roundingMode: mode })
      expect(neg.totals.taxMinor).toBe(-pos.totals.taxMinor)
      expect(neg.totals.withheldMinor).toBe(-pos.totals.withheldMinor)
      expect(neg.lines.map((l) => l.taxMinor)).toEqual(pos.lines.map((l) => -l.taxMinor))
    }
  })
})

describe("bounds and validation", () => {
  it("refuses an amount above the maximum", () => {
    expect(code({ lines: [{ lineId: "a", amountMinor: TAX_MAX_AMOUNT_MINOR + 1n, components: [added("V", TEST_RATE_10)] }] })).toBe(
      TaxErrorCode.TAX_CALC_AMOUNT_OUT_OF_BOUNDS,
    )
  })
  it("refuses an output above the maximum", () => {
    expect(code({ lines: [{ lineId: "a", amountMinor: TAX_MAX_AMOUNT_MINOR, components: [added("V", TEST_RATE_10)] }] })).toBe(
      TaxErrorCode.TAX_CALC_AMOUNT_OUT_OF_BOUNDS,
    )
  })
  it("accepts the maximum with no tax", () => {
    const out = run({ lines: [{ lineId: "a", amountMinor: TAX_MAX_AMOUNT_MINOR, components: [added("V", 0)] }] })
    expect(out.totals.grossMinor).toBe(TAX_MAX_AMOUNT_MINOR)
  })
  it("refuses bad rates, empty input and mixed pricing", () => {
    const line = (c: TaxComponentInput[]) => ({ lines: [{ lineId: "a", amountMinor: 100n, components: c }] })
    expect(code(line([added("V", -1)]))).toBe(TaxErrorCode.TAX_CALC_INVALID_RATE)
    expect(code(line([added("V", 10001)]))).toBe(TaxErrorCode.TAX_CALC_INVALID_RATE)
    expect(code(line([added("V", 1.5)]))).toBe(TaxErrorCode.TAX_CALC_INVALID_RATE)
    expect(code(line([]))).toBe(TaxErrorCode.TAX_CALC_NO_COMPONENTS)
    expect(code({ lines: [] })).toBe(TaxErrorCode.TAX_CALC_NO_LINES)
    expect(code(line([added("V", 100), included("T", 100)]))).toBe(TaxErrorCode.TAX_CALC_MIXED_BEHAVIOR)
  })
})

/* ---------- property tests (T8), seeded so a failure reproduces ---------- */

function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const int = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1))

describe("property tests", () => {
  const ITER = 400

  it("inclusive then exclusive round trip stays within one minor unit", () => {
    const r = rng(1)
    for (let i = 0; i < ITER; i++) {
      const rate = int(r, 0, 5000)
      const gross = BigInt(int(r, 0, 5_000_000))
      const inc = run({ lines: [{ lineId: "a", amountMinor: gross, components: [included("V", rate)] }] })
      const net = inc.lines[0]?.netMinor ?? 0n
      const exc = run({ lines: [{ lineId: "a", amountMinor: net, components: [added("V", rate)] }] })
      const diff = (exc.lines[0]?.grossMinor ?? 0n) - gross
      expect(diff <= 1n && diff >= -1n).toBe(true)
      expect((inc.lines[0]?.netMinor ?? 0n) + (inc.lines[0]?.taxMinor ?? 0n)).toBe(gross)
    }
  })

  it("line sums equal document sums in both rounding modes", () => {
    const r = rng(2)
    for (let i = 0; i < ITER; i++) {
      const n = int(r, 1, 8)
      const codes = [added("A", int(r, 0, 3000)), added("B", int(r, 0, 3000), "NET_PLUS_PREVIOUS")]
      const lines = Array.from({ length: n }, (_, k) => ({
        lineId: `l${k}`,
        amountMinor: BigInt(int(r, -100000, 1000000)),
        components: [...codes, withheld("W", int(r, 0, 1000), r() < 0.5 ? "NET" : "GROSS")],
      }))
      for (const mode of ["PER_LINE", "PER_DOCUMENT"] as const) {
        const out = run({ lines, roundingMode: mode })
        const sum = (f: (l: (typeof out.lines)[number]) => bigint) => out.lines.reduce((s, l) => s + f(l), 0n)
        expect(out.totals.netMinor).toBe(sum((l) => l.netMinor))
        expect(out.totals.taxMinor).toBe(sum((l) => l.taxMinor))
        expect(out.totals.grossMinor).toBe(sum((l) => l.grossMinor))
        expect(out.totals.withheldMinor).toBe(sum((l) => l.withheldMinor))
        expect(out.totals.netDueMinor).toBe(out.totals.grossMinor - out.totals.withheldMinor)
        for (const l of out.lines) expect(l.grossMinor).toBe(l.netMinor + l.taxMinor)
        const codeTax = out.byCode.filter((c) => c.behavior === "ADDED").reduce((s, c) => s + c.taxMinor, 0n)
        expect(codeTax).toBe(out.totals.taxMinor)
      }
    }
  })

  it("a credit note equals the original negated", () => {
    const r = rng(3)
    for (let i = 0; i < ITER; i++) {
      const inclusive = r() < 0.4
      const comps: TaxComponentInput[] = inclusive
        ? [included("A", int(r, 0, 2000)), included("B", int(r, 0, 2000), "NET_PLUS_PREVIOUS")]
        : [added("A", int(r, 0, 2000)), added("B", int(r, 0, 2000), "NET_PLUS_PREVIOUS")]
      const withW = r() < 0.5 ? [...comps, withheld("W", int(r, 0, 800), "GROSS")] : comps
      const lines = Array.from({ length: int(r, 1, 6) }, (_, k) => ({
        lineId: `l${k}`,
        amountMinor: BigInt(int(r, 0, 900000)),
        components: withW,
      }))
      for (const mode of ["PER_LINE", "PER_DOCUMENT"] as const) {
        const pos = run({ lines, roundingMode: mode })
        const neg = run({ lines: lines.map((l) => ({ ...l, amountMinor: -l.amountMinor })), roundingMode: mode })
        expect(neg.totals.netMinor).toBe(-pos.totals.netMinor)
        expect(neg.totals.taxMinor).toBe(-pos.totals.taxMinor)
        expect(neg.totals.grossMinor).toBe(-pos.totals.grossMinor)
        expect(neg.totals.withheldMinor).toBe(-pos.totals.withheldMinor)
        pos.lines.forEach((l, k) => {
          expect(neg.lines[k]?.components.map((c) => c.taxMinor)).toEqual(l.components.map((c) => -c.taxMinor))
        })
      }
    }
  })

  it("per document tax equals one rounding of the summed numerators per code", () => {
    const r = rng(4)
    for (let i = 0; i < ITER; i++) {
      const rate = int(r, 1, 3000)
      const lines = Array.from({ length: int(r, 2, 10) }, (_, k) => ({
        lineId: `l${k}`,
        amountMinor: BigInt(int(r, 1, 500000)),
        components: [added("V", rate)],
      }))
      const out = run({ lines, roundingMode: "PER_DOCUMENT" })
      const numerator = lines.reduce((s, l) => s + l.amountMinor * BigInt(rate), 0n)
      expect(out.totals.taxMinor).toBe(roundDiv(numerator, 10000n))
    }
  })
})

describe("calcProgressive", () => {
  /** TEST bracket set, not a statutory table. */
  const TEST_BRACKETS = [
    { lowerMinor: 0n, upperMinor: 10000n, rateBps: 0 },
    { lowerMinor: 10000n, upperMinor: 30000n, rateBps: 1000 },
    { lowerMinor: 30000n, upperMinor: null, rateBps: 2000 },
  ]
  const run2 = (base: bigint, opts = {}) => {
    const r = calcProgressive(base, TEST_BRACKETS, opts)
    if (!r.ok) throw new Error(r.code)
    return r.value
  }
  it("taxes each slice at its rate", () => {
    const out = run2(40000n)
    expect(out.brackets.map((b) => [b.sliceMinor, b.taxMinor])).toEqual([
      [10000n, 0n],
      [20000n, 2000n],
      [10000n, 2000n],
    ])
    expect(out.taxMinor).toBe(4000n)
  })
  it("is zero below the first taxed bracket and at zero", () => {
    expect(run2(5000n).taxMinor).toBe(0n)
    expect(run2(0n).taxMinor).toBe(0n)
  })
  it("applies exemption, relief and annualization as parameters", () => {
    // monthly 3000 x 12 = 36000, minus exemption 6000 = 30000 taxable -> 2000, relief 500 -> 1500, /12 = 125
    const out = run2(3000n, { annualizeNumerator: 12n, annualizeDenominator: 1n, exemptionMinor: 6000n, reliefMinor: 500n })
    expect(out.annualTaxMinor).toBe(2000n)
    expect(out.taxMinor).toBe(125n)
  })
  it("never goes negative when relief exceeds tax", () => {
    expect(run2(20000n, { reliefMinor: 999999n }).taxMinor).toBe(0n)
  })
  it("is continuous and non-decreasing across bracket edges", () => {
    let prev = 0n
    for (let b = 9990n; b <= 30010n; b += 7n) {
      const t = run2(b).taxMinor
      expect(t >= prev).toBe(true)
      prev = t
    }
  })
  it("rejects malformed bracket sets and scales", () => {
    const bad = (b: Parameters<typeof calcProgressive>[1]) => {
      const r = calcProgressive(1n, b)
      return r.ok ? null : r.code
    }
    expect(bad([])).toBe(TaxErrorCode.TAX_CALC_INVALID_BRACKETS)
    expect(bad([{ lowerMinor: 1n, upperMinor: null, rateBps: 0 }])).toBe(TaxErrorCode.TAX_CALC_INVALID_BRACKETS)
    expect(
      bad([
        { lowerMinor: 0n, upperMinor: 10n, rateBps: 0 },
        { lowerMinor: 11n, upperMinor: null, rateBps: 0 },
      ]),
    ).toBe(TaxErrorCode.TAX_CALC_INVALID_BRACKETS)
    expect(bad([{ lowerMinor: 0n, upperMinor: null, rateBps: 10001 }])).toBe(TaxErrorCode.TAX_CALC_INVALID_BRACKETS)
    const r = calcProgressive(1n, TEST_BRACKETS, { annualizeNumerator: 0n })
    expect(r.ok ? null : r.code).toBe(TaxErrorCode.TAX_CALC_INVALID_PERIOD_SCALE)
  })
})
