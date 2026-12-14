import { describe, expect, it } from "vitest"
import { MappingDefinitionSchema } from "@avuny/contracts"
import { unitsDescriptor } from "./descriptors/units.js"
import { itemsDescriptor } from "./descriptors/items.js"
import { accountsDescriptor } from "./descriptors/simple.js"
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

describe("validateRow unchanged (AC9)", () => {
  // An unchanged row is an update row that happens to leave required create fields blank,
  // so it must validate against the partial update shape, never the full create schema.
  const itemMapping = MappingDefinitionSchema.parse({
    version: 1,
    entity: "item",
    source: {},
    format: {},
    rules: ["sku", "description"].map((t) => ({ target: t, from: { column: t }, steps: [], onEmpty: "error" })),
  })
  const itemBase = { descriptor: itemsDescriptor, mapping: itemMapping, headers: ["sku", "description"], seenKeys: new Set<string>(), existingKeys: new Set<string>(), mode: "UPSERT" as const }
  it("a row matched by sku with only an unchanged description validates as UNCHANGED, not INVALID", () => {
    const id = "11111111-1111-4111-8111-111111111111"
    const r = validateRow({
      ...itemBase,
      cells: ["SKU-1", "same text"],
      // Item sku match keys are case-insensitive (lowercased).
      matchIds: new Map([["sku:sku-1", id]]),
      existingValues: new Map([["sku:sku-1", { name: "Widget", sku: "SKU-1", description: "same text" }]]),
    })
    expect(r.action).toBe("UNCHANGED")
    expect(r.issues).toEqual([])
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
    MappingDefinitionSchema.parse({ version: 1, entity: "x", source: {}, format: { moneyUnit: "major", ...format }, rules: rules.map((r) => ({ target: r.target, from: { column: r.target }, steps: r.steps ?? [], onEmpty: "ignore" })) })
  const run = (mapping: ReturnType<typeof m>, cells: string[], currencyExponent?: number) =>
    validateRow({ ...base, descriptor: moneyDescriptor, mapping, headers: ["cost", "total", "plain"], cells, currencyExponent })

  it("converts major to minor and leaves other fields alone", () => {
    const r = run(m([{ target: "cost" }, { target: "total" }, { target: "plain" }]), ["5", "125.75", "7.5"])
    expect(r.input).toEqual({ cost: "500", total: "12575", plain: "7.5" })
    expect(r.issues).toEqual([])
  })
  it.each([
    [0, "5", "5"],
    [2, "5", "500"],
    [3, "5", "5000"],
    [0, "5.5", "6"],
    [3, "5.1234", "5123"],
  ])("amount with %i decimals: %s becomes %s", (exp, typed, stored) => {
    expect(run(m([{ target: "total" }]), ["", typed, ""], exp).input.total).toBe(stored)
  })
  it.each([
    [0, "5", "5"],
    [2, "5", "500"],
    [3, "5.25", "5250"],
  ])("unit cost with %i decimals: %s becomes %s", (exp, typed, stored) => {
    expect(run(m([{ target: "cost" }]), [typed, "", ""], exp).input.cost).toBe(stored)
  })
  it("does not convert twice when the mapping already has toMinorUnits", () => {
    expect(run(m([{ target: "cost", steps: [{ fn: "toMinorUnits" }] }]), ["5", "", ""]).input.cost).toBe("500")
    const legacy = run(m([{ target: "cost", steps: [{ fn: "toMinorUnits" }] }], { moneyUnit: undefined }), ["5", "", ""])
    expect(legacy.input.cost).toBe("500")
    expect(legacy.issues).toEqual([])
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
  it("a legacy mapping without a unit keeps its old meaning and warns, whatever the numbers look like", () => {
    const legacy = m([{ target: "cost" }, { target: "total" }], { moneyUnit: undefined })
    const small = run(legacy, ["5", "500", ""])
    expect(small.input).toEqual({ cost: "5", total: "500" })
    expect(small.issues.map((i) => i.code)).toEqual(["IMPORT_MONEY_LEGACY_UNITS", "IMPORT_MONEY_LEGACY_UNITS"])
    const big = run(legacy, ["123456789", "99", ""])
    expect(big.input).toEqual({ cost: "123456789", total: "99" })
  })
  it("a mapping set to minor units keeps the value and does not warn", () => {
    const r = run(m([{ target: "cost" }], { moneyUnit: "minor" }), ["5", "", ""])
    expect(r.input.cost).toBe("5")
    expect(r.issues).toEqual([])
  })
})

describe("validateRow blank cells", () => {
  // Blank cells never reach the input: on update they leave the existing value unchanged, and an
  // import never erases data, so the create schema must not fail an UPDATE row for a required
  // field the file leaves blank.
  const amap = MappingDefinitionSchema.parse({
    version: 1,
    entity: "accounting",
    source: {},
    format: {},
    // Required targets carry onEmpty "error", the shape the web mapping step generates.
    rules: ["code", "name", "description", "type"].map((t) => ({ target: t, from: { column: t }, steps: [], onEmpty: t === "description" ? "null" : "error" })),
  })
  const abase = { descriptor: accountsDescriptor, mapping: amap, headers: ["code", "name", "description", "type"], seenKeys: new Set<string>(), existingKeys: new Set<string>(), mode: "UPDATE_ONLY" as const }
  it("an update row with a blank required field validates and keeps the field out of the input", () => {
    const r = validateRow({ ...abase, existingKeys: new Set(["1001"]), cells: ["1001", "", "New text", "EXPENSE"] })
    expect(r.action).toBe("UPDATE")
    expect(r.issues).toEqual([])
    expect(r.input).toEqual({ code: "1001", description: "New text", type: "EXPENSE" })
  })
  it("a create row with a blank required field is still rejected", () => {
    const r = validateRow({ ...abase, mode: "UPSERT" as const, cells: ["1002", "", "New text", "EXPENSE"] })
    expect(r.action).toBe("REJECT")
    expect(r.issues[0]?.code).toBe("IMPORT_FIELD_INVALID")
  })
})

describe("validateRow unit match keys", () => {
  // Units match by symbol (strong, case-sensitive) or name (weak), so an update row still finds
  // the record when the other field changes. The composite natural key stays for duplicates.
  const ids = new Map([
    ["symbol:kg", "U1"],
    ["name:kilogram", "U1"],
    ["symbol:lb", "U2"],
    ["name:pound", "U2"],
  ])
  it("a rename row finds the unit by symbol and validates against the partial schema", () => {
    const r = validateRow({ ...base, mode: "UPSERT", cells: ["Kilogramme", "kg", ""], matchIds: ids })
    expect(r.action).toBe("UPDATE")
    expect(r.issues).toEqual([])
  })
  it("a re-symbol row finds the unit by name", () => {
    const r = validateRow({ ...base, mode: "UPDATE_ONLY", cells: ["Pound", "lbm", ""], matchIds: ids })
    expect(r.action).toBe("UPDATE")
  })
  it("an unknown unit creates on UPSERT and is rejected on UPDATE_ONLY", () => {
    const cells = ["Ounce", "oz", "weight"]
    expect(validateRow({ ...base, mode: "UPSERT", cells, matchIds: ids }).action).toBe("CREATE")
    expect(validateRow({ ...base, mode: "UPDATE_ONLY", cells, matchIds: ids }).issues[0]?.code).toBe("IMPORT_NOT_FOUND")
  })
  it("a create-mode row whose symbol or name is taken is a duplicate, not a second record", () => {
    const r = validateRow({ ...base, cells: ["Kilo", "kg", "weight"], matchIds: ids })
    expect(r.issues[0]?.code).toBe("IMPORT_DUPLICATE_EXISTING")
    const byName = validateRow({ ...base, cells: ["Kilogram", "kgr", "weight"], matchIds: ids })
    expect(byName.issues[0]?.code).toBe("IMPORT_DUPLICATE_EXISTING")
  })
})
