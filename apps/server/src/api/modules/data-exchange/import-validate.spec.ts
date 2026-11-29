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
