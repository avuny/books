import type { AssemblyAbsorptionResponse } from "@avuny/contracts"
import { describe, expect, it } from "vitest"

import { absorptionVarianceKey } from "./absorption-variance"

type VarianceInput = Pick<
  AssemblyAbsorptionResponse,
  "actualComplete" | "absorbedAccount" | "variance"
>

const base: VarianceInput = {
  absorbedAccount: {
    accountId: "11111111-1111-4111-8111-111111111111",
    accountCode: "5600",
    accountName: "Manufacturing cost absorbed",
  },
  actualComplete: true,
  variance: "NONE",
}

describe("absorptionVarianceKey", () => {
  it("reads the totals as a comparison only when both sides are real", () => {
    expect(absorptionVarianceKey(base)).toBe("onTarget")
    expect(absorptionVarianceKey({ ...base, variance: "UNDER" })).toBe("under")
    expect(absorptionVarianceKey({ ...base, variance: "OVER" })).toBe("over")
  })

  it("refuses to claim fully absorbed while the actual is incomplete", () => {
    // The case the screen got wrong: a cost type with no expense account makes the actual a floor,
    // so a zero difference is not agreement.
    expect(absorptionVarianceKey({ ...base, actualComplete: false })).toBe(
      "notComparable"
    )
  })

  it("refuses to claim fully absorbed with no absorption account mapped", () => {
    expect(absorptionVarianceKey({ ...base, absorbedAccount: null })).toBe(
      "notComparable"
    )
  })

  it("has nothing to compare before the report loads", () => {
    expect(absorptionVarianceKey(null)).toBe("notComparable")
  })
})
