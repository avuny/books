import { describe, expect, it } from "vitest"
import {
  MappingDefinitionSchema,
  applyMapping,
  headerDistance,
  headerFingerprint,
  suggestMapping,
  validateMapping,
  type MappingDefinition,
  type TargetField,
} from "./index.js"

const targets: TargetField[] = [
  { key: "name", label: { en: "Name", ar: "الاسم" }, aliases: { en: ["Item name", "Product"] }, required: true, importable: true, type: "text" },
  { key: "sku", label: { en: "SKU", ar: "رمز الصنف" }, aliases: { en: ["Item code"] }, required: false, importable: true, type: "text" },
  { key: "price", label: { en: "Sale price", ar: "سعر البيع" }, required: false, importable: true, type: "decimal" },
  { key: "category", label: { en: "Category", ar: "الفئة" }, required: false, importable: true, type: "ref" },
  { key: "status", label: { en: "Status", ar: "الحالة" }, required: false, importable: false, type: "enum" },
]

const def = (over: Partial<MappingDefinition> = {}): MappingDefinition =>
  MappingDefinitionSchema.parse({
    version: 1,
    entity: "item",
    source: { system: "generic" },
    format: {},
    rules: [],
    ...over,
  })

describe("suggestMapping", () => {
  it("exact, alias and fuzzy matches with confidence", () => {
    const s = suggestMapping(["Name", "item code", "Sale  Price", "Categry", "Notes"], targets)
    const by = Object.fromEntries(s.map((x) => [x.rule.target, x.rule.confidence]))
    expect(by.name).toBe(100)
    expect(by.sku).toBe(90)
    expect(by.price).toBe(90)
    expect(by.category).toBeGreaterThanOrEqual(60)
    expect(by.category).toBeLessThanOrEqual(80)
    expect(s.find((x) => x.rule.target === "category")!.rule.confirmed).toBe(false)
    expect(s.find((x) => x.rule.target === "name")!.rule.confirmed).toBe(true)
  })
  it("matches Arabic labels", () => {
    const s = suggestMapping(["الاسم", "سعر البيع"], targets)
    expect(s.map((x) => x.rule.target)).toEqual(["name", "price"])
  })
  it("never maps protected fields, a column twice, or a destination twice", () => {
    const s = suggestMapping(["Status", "Name", "Name"], targets)
    expect(s.map((x) => x.rule.target)).toEqual(["name"])
  })
  it("caps tied columns at 60", () => {
    const tie: TargetField[] = [
      { key: "a", label: { en: "Name", ar: "ا" }, required: false, importable: true, type: "text" },
      { key: "b", label: { en: "Name", ar: "ب" }, required: false, importable: true, type: "text" },
    ]
    const s = suggestMapping(["Name"], tie)
    expect(s).toHaveLength(1)
    expect(s[0]!.tied).toBe(true)
    expect(s[0]!.rule.confidence).toBe(60)
  })
  it("is deterministic and uses profile names", () => {
    const h = ["Product/Service Name"]
    const a = suggestMapping(h, targets, { profileNames: { name: ["Product/Service Name"] } })
    expect(a[0]!.rule.confidence).toBe(95)
    expect(suggestMapping(h, targets)).toEqual(suggestMapping(h, targets))
  })
})

describe("fingerprint", () => {
  it("ignores order, case and punctuation", () => {
    expect(headerFingerprint(["Item_Name", "SKU"])).toBe(headerFingerprint(["sku", "item name"]))
    expect(headerFingerprint(["a"])).not.toBe(headerFingerprint(["b"]))
  })
  it("measures distance", () => {
    expect(headerDistance(["a", "b", "c"], ["a", "b", "d"])).toBe(2)
  })
})

describe("applyMapping", () => {
  const headers = ["Name", "First", "Last", "Price", "Active", "Kind", "Cat"]
  const rules = [
    { target: "name", from: { columns: ["First", "Last"] }, steps: [{ fn: "concat", args: { separator: " " } }, { fn: "collapseSpaces" }] },
    { target: "price", from: { column: "Price" }, steps: [{ fn: "toMinorUnits" }], onEmpty: "error" },
    { target: "active", from: { column: "Active" }, steps: [{ fn: "toBool" }] },
    {
      target: "type",
      from: { when: { op: "eq", column: "Kind", value: "S" }, then: { constant: "SERVICE" }, else: { constant: "STOCK" } },
    },
    { target: "category", from: { column: "Cat" }, steps: [{ fn: "resolveRef", args: { entity: "item_category", strategies: ["uniqueName"] } }] },
  ]
  it("runs rules, steps, conditions and reference requests", () => {
    const d = def({ rules: rules as never })
    const r = applyMapping(d, headers, ["", "Ann", "Lee", "1,234.50", "yes", "S", "Pens"], { currencyExponent: 2 })
    expect(r.issues).toEqual([])
    expect(r.output).toMatchObject({ name: "Ann Lee", price: "123450", active: true, type: "SERVICE" })
    expect(r.refRequests).toEqual([{ target: "category", entity: "item_category", strategies: ["uniqueName"], value: "Pens" }])
  })
  it("reports step errors per field and keeps other fields", () => {
    const d = def({ rules: rules as never })
    const r = applyMapping(d, headers, ["", "A", "B", "abc", "maybe", "X", ""], { currencyExponent: 2 })
    expect(r.issues.map((i) => [i.field, i.code])).toEqual([
      ["price", "IMPORT_NUMBER_INVALID"],
      ["active", "IMPORT_BOOL_INVALID"],
    ])
    expect(r.output.name).toBe("A B")
    expect(r.output.type).toBe("STOCK")
  })
  it("onEmpty modes", () => {
    const d = def({
      defaults: { qty: "1" },
      rules: [
        { target: "price", from: { column: "Price" }, steps: [], onEmpty: "error" },
        { target: "qty", from: { column: "Q" }, steps: [], onEmpty: "default" },
        { target: "note", from: { column: "N" }, steps: [], onEmpty: "null" },
        { target: "tag", from: { column: "T" }, steps: [], onEmpty: "ignore" },
      ] as never,
    })
    const r = applyMapping(d, ["Price", "Q", "N", "T"], ["", "", "", ""], { currencyExponent: 2 })
    expect(r.output).toEqual({ qty: "1", note: null })
    expect(r.issues).toEqual([{ field: "price", code: "IMPORT_REQUIRED_EMPTY", severity: "error" }])
  })
  it("warns when a mapped column is not in the file", () => {
    const d = def({ rules: [{ target: "name", from: { column: "Nope" }, steps: [], onEmpty: "ignore" }] as never })
    expect(applyMapping(d, ["Name"], ["x"], { currencyExponent: 2 }).issues[0]).toMatchObject({ code: "IMPORT_COLUMN_MISSING", severity: "warning" })
  })
  it("is pure: same input gives the same output", () => {
    const d = def({ rules: rules as never })
    const row = ["", "Ann", "Lee", "5", "no", "S", "x"]
    expect(applyMapping(d, headers, row, { currencyExponent: 2 })).toEqual(applyMapping(d, headers, row, { currencyExponent: 2 }))
  })
})

describe("schema and validateMapping", () => {
  it("rejects unknown transform names", () => {
    expect(() => def({ rules: [{ target: "a", from: { column: "A" }, steps: [{ fn: "eval" }] }] as never })).toThrow()
  })
  it("flags unknown, protected, duplicate, missing required, unconfirmed, ref misuse, missing value map", () => {
    const d = def({
      rules: [
        { target: "nope", from: { column: "A" }, steps: [], onEmpty: "ignore" },
        { target: "status", from: { column: "B" }, steps: [], onEmpty: "ignore" },
        { target: "sku", from: { column: "C" }, steps: [{ fn: "resolveRef", args: { entity: "x" } }, { fn: "valueMap", args: { map: "m" } }], onEmpty: "ignore", confidence: 70 },
        { target: "sku", from: { column: "D" }, steps: [], onEmpty: "ignore" },
      ] as never,
    })
    const codes = validateMapping(d, targets).map((i) => i.code)
    expect(codes).toEqual(
      expect.arrayContaining([
        "IMPORT_MAP_TARGET_UNKNOWN",
        "IMPORT_MAP_TARGET_PROTECTED",
        "IMPORT_MAP_DUPLICATE_TARGET",
        "IMPORT_MAP_REQUIRED_MISSING",
        "IMPORT_MAP_UNCONFIRMED",
        "IMPORT_MAP_REF_ON_NON_REF",
        "IMPORT_MAP_VALUE_MAP_MISSING",
      ])
    )
  })
  it("requires a money unit for a money column, unless the rule converts itself", () => {
    const money = [{ key: "cost", label: { en: "c", ar: "c" }, required: false, importable: true, type: "decimal", money: "rate" }] as never
    const rule = { target: "cost", from: { column: "Cost" }, steps: [], onEmpty: "ignore" }
    const codes = (d: ReturnType<typeof def>) => validateMapping(d, money).map((i) => i.code)
    expect(codes(def({ rules: [rule] as never }))).toEqual(["IMPORT_MAP_MONEY_UNIT_REQUIRED"])
    expect(codes(def({ rules: [{ ...rule, steps: [{ fn: "toMinorUnits" }] }] as never }))).toEqual([])
    expect(codes(def({ rules: [rule] as never, format: { moneyUnit: "major" } as never }))).toEqual([])
    expect(codes(def({ rules: [rule] as never, format: { moneyUnit: "minor" } as never }))).toEqual([])
  })
  it("passes a good mapping, accepts a default for a required field, checks columns and update set", () => {
    const good = def({ rules: [{ target: "sku", from: { column: "Code" }, steps: [], onEmpty: "ignore" }] as never, defaults: { name: "Unnamed" } })
    expect(validateMapping(good, targets, { headers: ["Code"] })).toEqual([])
    expect(validateMapping(good, targets, { headers: ["Other"] }).map((i) => i.code)).toEqual(["IMPORT_MAP_COLUMN_UNKNOWN"])
    expect(validateMapping(good, targets, { updatableFields: ["sku", "status"], descriptorUpdatable: ["sku"] })).toEqual([{ code: "IMPORT_MAP_UPDATE_FIELD", target: "status" }])
  })
})
