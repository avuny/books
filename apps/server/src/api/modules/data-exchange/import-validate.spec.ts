import { describe, expect, it } from "vitest"
import { MappingDefinitionSchema } from "@avuny/contracts"
import { unitsDescriptor } from "./descriptors/units.js"
import { validateRow } from "./import-validate.js"

const mapping = MappingDefinitionSchema.parse({
  version: 1,
  entity: "unit",
  source: {},
  format: {},
  rules: ["name", "symbol", "type"].map((t) => ({ target: t, from: { column: t }, steps: [], onEmpty: "error" })),
})
const base = { descriptor: unitsDescriptor, mapping, headers: ["name", "symbol", "type"], seenKeys: new Set<string>(), existingKeys: new Set<string>(), mode: "CREATE_ONLY" as const }

describe("validateRow", () => {
  it("creates a valid new row", () => {
    const r = validateRow({ ...base, cells: ["Kilogram", "kg", "weight"] })
    expect(r.action).toBe("CREATE")
    expect(r.issues).toEqual([])
  })
  it("rejects a schema error", () => {
    const r = validateRow({ ...base, cells: ["Kilogram", "kg", "nope"] })
    expect(r.action).toBe("REJECT")
    expect(r.issues[0]?.code).toBe("IMPORT_FIELD_INVALID")
  })
  it("rejects a duplicate in the file", () => {
    const r = validateRow({ ...base, cells: ["Kilogram", "kg", "weight"], seenKeys: new Set(["kg|kilogram"]) })
    expect(r.issues[0]?.code).toBe("IMPORT_DUPLICATE_IN_FILE")
  })
  it("applies the mode to existing records", () => {
    const existing = new Set(["kg|kilogram"])
    const c = ["Kilogram", "kg", "weight"]
    expect(validateRow({ ...base, cells: c, existingKeys: existing }).issues[0]?.code).toBe("IMPORT_DUPLICATE_EXISTING")
    expect(validateRow({ ...base, cells: c, existingKeys: existing, mode: "UPSERT" }).action).toBe("UPDATE")
    expect(validateRow({ ...base, cells: c, mode: "UPDATE_ONLY" }).issues[0]?.code).toBe("IMPORT_NOT_FOUND")
  })
})

describe("validateRow external ids", () => {
  const withExt = MappingDefinitionSchema.parse({
    version: 1,
    entity: "unit",
    source: {},
    format: {},
    rules: ["name", "symbol", "type", "externalId"].map((t) => ({ target: t, from: { column: t }, steps: [], onEmpty: t === "externalId" ? "null" : "error" })),
  })
  const b = { ...base, mapping: withExt, headers: ["name", "symbol", "type", "externalId"] }
  const A = "11111111-1111-4111-8111-111111111111"
  it("treats a known external id as an update of that record even when the name is new", () => {
    const r = validateRow({ ...b, mode: "UPSERT", cells: ["Kilo", "kg", "weight", "QB-1"], externalIds: new Map([["QB-1", [A]]]) })
    expect(r.action).toBe("UPDATE")
    const createOnly = validateRow({ ...b, cells: ["Kilo", "kg", "weight", "QB-1"], externalIds: new Map([["QB-1", [A]]]) })
    expect(createOnly.issues[0]?.code).toBe("IMPORT_DUPLICATE_EXISTING")
  })
  it("rejects an external id that points at two records", () => {
    const r = validateRow({ ...b, mode: "UPSERT", cells: ["Kilo", "kg", "weight", "QB-1"], externalIds: new Map([["QB-1", [A, "22222222-2222-4222-8222-222222222222"]]]) })
    expect(r.issues[0]).toMatchObject({ code: "IMPORT_REF_AMBIGUOUS", field: "externalId" })
  })
  it("creates when the external id is new", () => {
    const r = validateRow({ ...b, cells: ["Kilo", "kg", "weight", "QB-9"], externalIds: new Map() })
    expect(r.action).toBe("CREATE")
  })
})

describe("validateRow money (major units at the import boundary)", () => {
  const moneyDescriptor = {
    key: "x",
    targets: [
      { key: "cost", label: { en: "c", ar: "c" }, required: false, importable: true, type: "decimal", money: "rate" },
      { key: "total", label: { en: "t", ar: "t" }, required: false, importable: true, type: "integer", money: "amount" },
      { key: "plain", label: { en: "p", ar: "p" }, required: false, importable: true, type: "decimal" },
    ],
    keyOf: () => "k",
    validate: () => ({ ok: true }),
  } as unknown as typeof unitsDescriptor
  const m = (rules: Array<{ target: string; steps?: Array<{ fn: string }> }>, format: Record<string, unknown> = {}) =>
    MappingDefinitionSchema.parse({ version: 1, entity: "x", source: {}, format, rules: rules.map((r) => ({ target: r.target, from: { column: r.target }, steps: r.steps ?? [], onEmpty: "ignore" })) })
  const run = (mapping: ReturnType<typeof m>, cells: string[], currencyExponent?: number) =>
    validateRow({ ...base, descriptor: moneyDescriptor, mapping, headers: ["cost", "total", "plain"], cells, currencyExponent })

  it("converts major to minor and leaves other fields alone", () => {
    const r = run(m([{ target: "cost" }, { target: "total" }, { target: "plain" }]), ["5", "125.75", "7.5"])
    expect(r.input).toEqual({ cost: "500", total: "12575", plain: "7.5" })
    expect(r.issues).toEqual([])
  })
  it("uses the currency exponent", () => {
    expect(run(m([{ target: "cost" }]), ["5", "", ""], 0).input.cost).toBe("5")
    expect(run(m([{ target: "cost" }]), ["5", "", ""], 3).input.cost).toBe("5000")
  })
  it("does not convert twice when the mapping already has toMinorUnits", () => {
    const r = run(m([{ target: "cost", steps: [{ fn: "toMinorUnits" }] }]), ["5", "", ""])
    expect(r.input.cost).toBe("500")
  })
  it("reads canonical decimal text produced by an earlier step", () => {
    const r = run(m([{ target: "cost", steps: [{ fn: "toDecimal" }] }], { decimalSeparator: ",", thousands: "." }), ["1.234,5", "", ""])
    expect(r.input.cost).toBe("123450")
  })
  it("warns when an amount is rounded and rejects non numbers", () => {
    const rounded = run(m([{ target: "total" }]), ["", "1.005", ""])
    expect(rounded.input.total).toBe("101")
    expect(rounded.issues.map((i) => i.code)).toEqual(["IMPORT_MONEY_ROUNDED"])
    const bad = run(m([{ target: "total" }]), ["", "abc", ""])
    expect(bad.action).toBe("REJECT")
    expect(bad.issues[0]?.code).toBe("IMPORT_NUMBER_INVALID")
  })
})
