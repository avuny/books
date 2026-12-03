import { describe, expect, it } from "vitest"
import { TAX_CODE_MAX_LENGTH, TAX_NAME_MAX_LENGTH } from "../constants.js"
import { EGYPT_TAX_PACK, EGYPT_RULE_PRIORITY_START } from "./egypt.js"

describe("Egypt tax pack", () => {
  it("has unique system keys, class codes and rule priorities", () => {
    const keys = EGYPT_TAX_PACK.codes.map((c) => c.systemKey)
    expect(new Set(keys).size).toBe(keys.length)
    const classes = EGYPT_TAX_PACK.classes.map((c) => `${c.kind}:${c.code}`)
    expect(new Set(classes).size).toBe(classes.length)
    const prios = EGYPT_TAX_PACK.rules.map((r) => r.priority)
    expect(new Set(prios).size).toBe(prios.length)
    expect(Math.min(...prios)).toBeGreaterThanOrEqual(EGYPT_RULE_PRIORITY_START)
  })

  it("fits the column limits", () => {
    for (const c of EGYPT_TAX_PACK.codes) {
      expect(c.systemKey.length).toBeLessThanOrEqual(TAX_CODE_MAX_LENGTH)
      expect(c.nameEn.length).toBeLessThanOrEqual(TAX_NAME_MAX_LENGTH)
      expect(c.nameAr.length).toBeLessThanOrEqual(TAX_NAME_MAX_LENGTH)
    }
  })

  it("keeps the withholding base rule: WITHHELD has a base, everything else has none", () => {
    for (const c of EGYPT_TAX_PACK.codes) expect(c.withholdingBase !== null).toBe(c.behavior === "WITHHELD")
  })

  it("carries no figure: no rate, bracket, source reference or sign-off field, no ACTIVE status, no percent", () => {
    const keys = new Set<string>()
    const walk = (v: unknown) => {
      if (Array.isArray(v)) v.forEach(walk)
      else if (v && typeof v === "object")
        for (const [k, x] of Object.entries(v)) {
          keys.add(k)
          walk(x)
        }
    }
    walk(EGYPT_TAX_PACK)
    for (const k of keys) expect(k).not.toMatch(/rate(?!ble)|bps|bracket|sourceRef|signedOff|status|amount/i)
    const text = JSON.stringify(EGYPT_TAX_PACK)
    expect(text).not.toContain("ACTIVE")
    expect(text).not.toMatch(/\d+(\.\d+)?\s?%/)
  })

  it("rules point at pack codes and pack classes of the right kind", () => {
    const codes = new Set(EGYPT_TAX_PACK.codes.map((c) => c.systemKey))
    const cls = new Map(EGYPT_TAX_PACK.classes.map((c) => [c.code, c.kind]))
    for (const r of EGYPT_TAX_PACK.rules) {
      expect(codes.has(r.resultCodeKey)).toBe(true)
      if (r.itemClassCode) expect(cls.get(r.itemClassCode)).toBe("ITEM")
      if (r.partyClassCode) expect(cls.get(r.partyClassCode)).toBe("PARTY")
    }
  })
})
