import { describe, expect, it } from "vitest"

import {
  toCreateAssemblyCostTypeInput,
  toUpdateAssemblyCostTypeInput,
  type AssemblyCostTypeFormValues,
} from "./assembly-cost-type-form-schema"

const ACCOUNT = "0d9c4c1e-2f31-4d3a-9a3e-3d0f5b6c7a81"

const values = (
  over: Partial<AssemblyCostTypeFormValues> = {}
): AssemblyCostTypeFormValues => ({
  name: "Assembly labor",
  kind: "LABOR",
  rate: "",
  unitLabel: "",
  notes: "",
  expenseAccountId: "",
  ...over,
})

describe("assembly cost type form mapping", () => {
  it("sends the chosen expense account id", () => {
    const input = toCreateAssemblyCostTypeInput(
      values({ expenseAccountId: ACCOUNT }),
      2
    )
    expect(!("invalid" in input) && input.expenseAccountId).toBe(ACCOUNT)
  })

  it("sends null when no expense account is chosen", () => {
    const input = toCreateAssemblyCostTypeInput(values(), 2)
    expect(!("invalid" in input) && input.expenseAccountId).toBe(null)
  })

  it("keeps the account when the update form submits it unchanged", () => {
    const input = toUpdateAssemblyCostTypeInput(
      values({ expenseAccountId: ACCOUNT, name: "Renamed" }),
      2
    )
    expect(!("invalid" in input) && input).toMatchObject({
      name: "Renamed",
      expenseAccountId: ACCOUNT,
    })
  })

  it("clears the account when the update form sends the empty choice", () => {
    const input = toUpdateAssemblyCostTypeInput(
      values({ expenseAccountId: "" }),
      2
    )
    expect(!("invalid" in input) && input.expenseAccountId).toBe(null)
  })

  it("still converts the rate and rejects a bad one", () => {
    const ok = toCreateAssemblyCostTypeInput(values({ rate: "12.50" }), 2)
    expect(!("invalid" in ok) && ok.defaultRateMinor).toBe("1250")
    const bad = toCreateAssemblyCostTypeInput(values({ rate: "12.505" }), 2)
    expect("invalid" in bad).toBe(true)
  })
})
