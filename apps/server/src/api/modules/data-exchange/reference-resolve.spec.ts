import { MappingDefinitionSchema } from "@avuny/contracts"
import { describe, expect, it } from "vitest"
import { buildReferenceIndex, resolveReference } from "./reference-resolve.js"
import { categoriesDescriptor } from "./descriptors/simple.js"
import { validateRow } from "./import-validate.js"

const A = "11111111-1111-4111-8111-111111111111"
const B = "22222222-2222-4222-8222-222222222222"
const C = "33333333-3333-4333-8333-333333333333"
const index = buildReferenceIndex({
  records: [
    { id: A, key: "1000", name: "Cash" },
    { id: B, key: "1100", name: "Bank" },
    { id: C, key: "1200", name: "Bank" },
  ],
  external: [
    { externalId: "QB-7", internalId: A },
    { externalId: "GHOST", internalId: "99999999-9999-4999-8999-999999999999" },
  ],
})

describe("resolveReference", () => {
  it("resolves by internal id, external id, natural key", () => {
    expect(resolveReference(A.toUpperCase(), index)).toEqual({ status: "resolved", id: A, by: "internalId" })
    expect(resolveReference("QB-7", index)).toEqual({ status: "resolved", id: A, by: "externalId" })
    expect(resolveReference(" 1100 ", index)).toEqual({ status: "resolved", id: B, by: "naturalKey" })
  })
  it("name that matches two records is ambiguous", () => {
    expect(resolveReference("bank", index)).toEqual({ status: "ambiguous", matches: 2, by: "name" })
  })
  it("unknown, empty and external ids of deleted records are missing", () => {
    expect(resolveReference("nope", index).status).toBe("missing")
    expect(resolveReference("  ", index).status).toBe("missing")
    expect(resolveReference("GHOST", index).status).toBe("missing")
  })
  it("respects the strategy list", () => {
    expect(resolveReference("Cash", index, ["internalId", "externalId"]).status).toBe("missing")
    expect(resolveReference("Cash", index, ["name"])).toMatchObject({ status: "resolved", id: A })
  })
})

describe("validateRow references", () => {
  const mapping = MappingDefinitionSchema.parse({
    version: 1,
    entity: "item_category",
    source: {},
    format: {},
    rules: [
      { target: "name", from: { column: "name" }, steps: [], onEmpty: "error" },
      { target: "parentId", from: { column: "parent" }, steps: [], onEmpty: "null" },
    ],
  })
  const base = { descriptor: categoriesDescriptor, headers: ["name", "parent"], mode: "CREATE_ONLY" as const, seenKeys: new Set<string>(), existingKeys: new Set<string>() }
  const idx = { item_category: index }
  it("replaces the parent value with the id and warns when matched by name", () => {
    const r = validateRow({ ...base, mapping: mapping, cells: ["Snacks", "Cash"], referenceIndexes: idx })
    expect(r.action).toBe("CREATE")
    expect(r.input.parentId).toBe(A)
    expect(r.issues.map((i) => i.code)).toContain("IMPORT_REF_BY_NAME")
  })
  it("rejects missing and ambiguous parents", () => {
    const m = validateRow({ ...base, mapping: mapping, cells: ["Snacks", "zzz"], referenceIndexes: idx })
    expect(m.issues[0]).toMatchObject({ code: "IMPORT_REF_MISSING", field: "parentId" })
    const amb = validateRow({ ...base, mapping: mapping, cells: ["Snacks", "Bank"], referenceIndexes: idx })
    expect(amb.issues[0]).toMatchObject({ code: "IMPORT_REF_AMBIGUOUS" })
    expect(amb.action).toBe("REJECT")
  })
})
