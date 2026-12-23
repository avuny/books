import { describe, expect, it } from "vitest"

import { createBatchFormSchema, toCreateBatchInput } from "./batch-form-schema"

const ERRORS = {
  expiresBeforeManufactured: "SENTINEL_EXPIRY_BEFORE_MANUFACTURED",
  shelfLifePair: "SENTINEL_SHELF_LIFE_PAIR",
}

const schema = createBatchFormSchema(ERRORS)
const itemId = "3f1c9d5e-0b7a-4c2d-8e6f-1a2b3c4d5e6f"

const base = {
  number: "LOT-2026-014",
  manufacturedOn: "",
  expiresOn: "",
  shelfLifeValue: "",
  shelfLifeUnit: "",
  notes: "",
}

function issuePaths(input: unknown) {
  const result = schema.safeParse(input)
  return result.success
    ? []
    : result.error.issues.map((issue) => issue.path.join("."))
}

describe("batch form schema", () => {
  it("accepts a number on its own and turns the empty fields into null", () => {
    const result = schema.safeParse(base)
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data).toEqual({
      number: "LOT-2026-014",
      manufacturedOn: null,
      expiresOn: null,
      shelfLifeValue: null,
      shelfLifeUnit: null,
      notes: "",
    })
  })

  it("requires a batch number", () => {
    expect(issuePaths({ ...base, number: "" })).toContain("number")
    expect(issuePaths({ ...base, number: "   " })).toContain("number")
  })

  it("keeps the dates and the shelf life when they are given", () => {
    const result = schema.safeParse({
      ...base,
      manufacturedOn: "2026-01-10",
      expiresOn: "2027-01-10",
      shelfLifeValue: "12",
      shelfLifeUnit: "MONTH",
      notes: "  first pallet  ",
    })
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.manufacturedOn).toBe("2026-01-10")
    expect(result.data.expiresOn).toBe("2027-01-10")
    expect(result.data.shelfLifeValue).toBe(12)
    expect(result.data.shelfLifeUnit).toBe("MONTH")
    expect(result.data.notes).toBe("first pallet")
  })

  it("refuses an expiry before the manufacturing date", () => {
    expect(
      issuePaths({
        ...base,
        manufacturedOn: "2026-05-01",
        expiresOn: "2026-04-30",
      })
    ).toContain("expiresOn")
  })

  it("allows the same day for both dates", () => {
    expect(
      issuePaths({
        ...base,
        manufacturedOn: "2026-05-01",
        expiresOn: "2026-05-01",
      })
    ).toEqual([])
  })

  it("refuses a shelf life value without its unit", () => {
    expect(issuePaths({ ...base, shelfLifeValue: "24" })).toContain(
      "shelfLifeUnit"
    )
  })

  it("refuses a shelf life unit without its value", () => {
    expect(issuePaths({ ...base, shelfLifeUnit: "MONTH" })).toContain(
      "shelfLifeUnit"
    )
  })

  it("refuses a fractional or negative shelf life", () => {
    expect(
      issuePaths({ ...base, shelfLifeValue: "1.5", shelfLifeUnit: "MONTH" })
    ).toContain("shelfLifeValue")
    expect(
      issuePaths({ ...base, shelfLifeValue: "-3", shelfLifeUnit: "DAY" })
    ).toContain("shelfLifeValue")
  })

  it("refuses a date that is not a calendar date", () => {
    expect(issuePaths({ ...base, expiresOn: "10/01/2027" })).toContain(
      "expiresOn"
    )
  })

  it("maps the form values onto the create input, blank notes as null", () => {
    const parsed = schema.parse({ ...base, manufacturedOn: "2026-01-10" })
    expect(toCreateBatchInput(parsed, itemId)).toEqual({
      itemId,
      number: "LOT-2026-014",
      manufacturedOn: "2026-01-10",
      expiresOn: null,
      notes: null,
      shelfLifeValue: null,
      shelfLifeUnit: null,
    })
  })
})
