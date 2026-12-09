import { describe, expect, it } from "vitest"
import { allocateProportional, reverseLineTax, reverseTaxSnapshot, type OriginalTaxRow } from "./reversal.js"

const row = (over: Partial<OriginalTaxRow>): OriginalTaxRow => ({
  lineId: "l1",
  position: 0,
  taxCodeId: "c1",
  rateVersionId: "r1",
  rateBps: 1000,
  behavior: "ADDED",
  baseMinor: 100000n,
  taxMinor: 10000n,
  recoverable: true,
  ...over,
})

describe("allocateProportional", () => {
  it("always adds up to the total", () => {
    for (const total of [0n, 1n, 7n, 100n, 99999n]) {
      const parts = allocateProportional(total, [3n, 5n, 7n])
      expect(parts.reduce((s, p) => s + p, 0n)).toBe(total)
    }
  })
  it("gives the extra unit to the largest remainder, earlier row on a tie", () => {
    expect(allocateProportional(1n, [1n, 1n])).toEqual([1n, 0n])
    expect(allocateProportional(2n, [1n, 1n, 1n])).toEqual([1n, 1n, 0n])
  })
  it("returns zeros when there is nothing to weigh", () => {
    expect(allocateProportional(5n, [0n, 0n])).toEqual([0n, 0n])
  })
})

describe("reverseTaxSnapshot (T9)", () => {
  const original = [
    row({ lineId: "l1", baseMinor: 100000n, taxMinor: 10000n }),
    row({ lineId: "l2", baseMinor: 33333n, taxMinor: 3333n }),
    row({ lineId: "l3", baseMinor: 5000n, taxMinor: 0n, behavior: "ZERO_RATED", rateBps: 0 }),
    row({ lineId: "l1", position: 1, behavior: "WITHHELD", baseMinor: 100000n, taxMinor: 500n }),
  ]
  const net = 138333n

  it("a credit of the whole document returns every row unchanged, withholding included", () => {
    const out = reverseTaxSnapshot(original, net, net, 13333n)
    expect(out).toHaveLength(4)
    expect(out.map((r) => r.baseMinor)).toEqual([100000n, 33333n, 5000n, 100000n])
    expect(out.map((r) => r.taxMinor)).toEqual([10000n, 3333n, 0n, 500n])
  })

  it("a partial credit reverses the same share of withholding (#972)", () => {
    const out = reverseTaxSnapshot(original, net, 69167n, 6667n)
    const withheld = out.filter((r) => r.behavior === "WITHHELD")
    expect(withheld.map((r) => [r.baseMinor, r.taxMinor])).toEqual([[50000n, 250n]])
  })

  it("a partial credit keeps the code, rate and rate version of the original and sums to the credited tax", () => {
    const out = reverseTaxSnapshot(original, net, 69167n, 6667n)
    expect(out.filter((r) => r.behavior !== "WITHHELD").reduce((s, r) => s + r.taxMinor, 0n)).toBe(6667n)
    expect(out.every((r) => r.rateVersionId === original[0]?.rateVersionId && r.taxCodeId === "c1")).toBe(true)
    expect(out.every((r) => r.baseMinor >= 0n && r.taxMinor >= 0n)).toBe(true)
  })

  it("returns nothing for a document with no taxed rows", () => {
    expect(reverseTaxSnapshot([], net, net, 0n)).toEqual([])
  })
})

describe("reverseLineTax", () => {
  const line = [
    row({ lineId: "b1", baseMinor: 10000n, taxMinor: 1000n }),
    row({ lineId: "b1", position: 1, taxCodeId: "c2", baseMinor: 10000n, taxMinor: 400n, recoverable: false }),
    row({ lineId: "b1", position: 2, behavior: "WITHHELD", baseMinor: 10000n, taxMinor: 300n }),
  ]
  it("crediting the whole line returns its rows unchanged and splits recoverable from non-recoverable", () => {
    const r = reverseLineTax(line, 10000n, 10000n)
    expect(r.rows.map((x) => x.taxMinor)).toEqual([1000n, 400n, 300n])
    expect(r.recoverableMinor).toBe(1000n)
    expect(r.nonRecoverableMinor).toBe(400n)
    expect(r.withheldMinor).toBe(300n)
  })
  it("a partial credit scales every row half up and keeps the original code and rate version", () => {
    const r = reverseLineTax(line, 10000n, 2500n)
    expect(r.rows.map((x) => [x.baseMinor, x.taxMinor])).toEqual([[2500n, 250n], [2500n, 100n], [2500n, 75n]])
    expect(r.withheldMinor).toBe(75n)
    expect(r.rows.every((x) => x.rateVersionId === "r1")).toBe(true)
  })
  it("partial credits sum to the original tax exactly, never over (net 100, tax 14, credits 33/33/34)", () => {
    const one = [row({ lineId: "b1", baseMinor: 100n, taxMinor: 14n })]
    const taxes: bigint[] = []
    let priorNet = 0n
    let priorTax = 0n
    for (const credit of [33n, 33n, 34n]) {
      const r = reverseLineTax(one, 100n, credit, { priorCreditNetMinor: priorNet, priorCreditedTaxMinor: priorTax })
      taxes.push(r.recoverableMinor)
      priorNet += credit
      priorTax += r.recoverableMinor
    }
    expect(taxes).toEqual([5n, 4n, 5n])
    expect(priorTax).toBe(14n)
  })
  it("partial credits sum to the original tax exactly, never under (net 100, tax 10, credits 33/33/34)", () => {
    const one = [row({ lineId: "b1", baseMinor: 100n, taxMinor: 10n })]
    const taxes: bigint[] = []
    let priorNet = 0n
    let priorTax = 0n
    for (const credit of [33n, 33n, 34n]) {
      const r = reverseLineTax(one, 100n, credit, { priorCreditNetMinor: priorNet, priorCreditedTaxMinor: priorTax })
      taxes.push(r.recoverableMinor)
      priorNet += credit
      priorTax += r.recoverableMinor
    }
    expect(taxes).toEqual([3n, 4n, 3n])
    expect(priorTax).toBe(10n)
  })
  it("corrects a line already over-credited by independent rounding on the next credit", () => {
    const one = [row({ lineId: "b1", baseMinor: 100n, taxMinor: 14n })]
    // Earlier credits of 33+33 took 5+5=10 under the old rule; the final 34 must take 4, not 5.
    const r = reverseLineTax(one, 100n, 34n, { priorCreditNetMinor: 66n, priorCreditedTaxMinor: 10n })
    expect(r.recoverableMinor).toBe(4n)
  })
  it("option B: a credit after an over-credit carries a negative tax line reversing the excess (#964)", () => {
    const one = [row({ lineId: "b1", baseMinor: 100n, taxMinor: 14n })]
    // Earlier credits of 66 net already took 15 tax, one more than the original 14. The final
    // credit of 34 must reverse that excess: cumulative share 14 minus 15 taken is -1, not 0.
    const r = reverseLineTax(one, 100n, 34n, { priorCreditNetMinor: 66n, priorCreditedTaxMinor: 15n })
    expect(r.rows.map((x) => [x.baseMinor, x.taxMinor])).toEqual([[34n, -1n]])
    expect(r.recoverableMinor).toBe(-1n)
    expect(15n + r.recoverableMinor).toBe(14n)
  })
  it("withholding telescopes on prior credited net and is not reduced by prior tax taken (#972)", () => {
    const rowsIn = [
      row({ lineId: "b1", baseMinor: 100n, taxMinor: 14n }),
      row({ lineId: "b1", position: 1, behavior: "WITHHELD", baseMinor: 100n, taxMinor: 5n }),
    ]
    let priorNet = 0n
    let priorTax = 0n
    const withheld: bigint[] = []
    for (const credit of [33n, 33n, 34n]) {
      const r = reverseLineTax(rowsIn, 100n, credit, { priorCreditNetMinor: priorNet, priorCreditedTaxMinor: priorTax })
      withheld.push(r.withheldMinor)
      priorNet += credit
      priorTax += r.recoverableMinor
    }
    expect(withheld).toEqual([2n, 1n, 2n])
    expect(withheld.reduce((s, w) => s + w, 0n)).toBe(5n)
    expect(priorTax).toBe(14n)
  })
  it("a line with no net credits nothing", () => {
    expect(reverseLineTax(line, 0n, 0n)).toMatchObject({ recoverableMinor: 0n, withheldMinor: 0n })
  })
})
