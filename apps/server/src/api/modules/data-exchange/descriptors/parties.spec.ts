import { describe, expect, it } from "vitest"
import { MappingDefinitionSchema } from "@avuny/contracts"
import { customersDescriptor, vendorsDescriptor } from "./parties.js"
import { AMBIGUOUS_MATCH, pickMatch } from "../match-keys.js"
import { validateRow } from "../import-validate.js"

const cols = ["displayName", "taxNumber", "email", "phone", "addressLine1", "countryCode"]
const mapping = MappingDefinitionSchema.parse({
  version: 1,
  entity: "customer",
  source: {},
  format: {},
  rules: cols.map((c) => ({ target: c, from: { column: c }, steps: [], onEmpty: c === "displayName" ? "error" : "ignore" })),
})
const ids = new Map([
  ["tax:123", "p-1"],
  ["name:acme", "p-1"],
  ["name:twin", AMBIGUOUS_MATCH],
])
const base = { descriptor: customersDescriptor, mapping, headers: cols, mode: "UPSERT" as const, seenKeys: new Set<string>(), existingKeys: new Set(ids.keys()), matchIds: ids }
const run = (cells: string[], over = {}) => validateRow({ ...base, cells, ...over })

describe("party descriptors", () => {
  it("builds the create input with the role and one primary contact of each kind", () => {
    const p = customersDescriptor.prepare!({ displayName: "Acme", email: "a@acme.test", phone: "+201001234567", addressLine1: "1 Main", countryCode: "EG" })
    expect(p).toMatchObject({ roles: ["CUSTOMER"], partyType: "ORGANIZATION", emails: [{ email: "a@acme.test", isPrimary: true }] })
    expect((p.addresses as unknown[]).length).toBe(1)
    expect(vendorsDescriptor.prepare!({ displayName: "V" }).roles).toEqual(["VENDOR"])
  })
  it("creates a valid new customer", () => {
    expect(run(["New Co", "", "n@co.test", "", "", ""]).action).toBe("CREATE")
  })
  it("matches by tax number, then by name", () => {
    expect(run(["Other name", "123", "", "", "", ""]).action).toBe("UPDATE")
    expect(run(["Acme", "", "", "", "", ""]).action).toBe("UPDATE")
  })
  it("an update row with a blank Name cell keeps the existing value and still validates (#778)", () => {
    // Blank displayName matches by tax number and must not fail the required-field check.
    expect(run(["", "123", "", "", "", ""]).action).toBe("UPDATE")
    expect(run(["", "123", "", "", "", ""], { descriptor: { ...vendorsDescriptor, key: "vendor" } }).action).toBe("UPDATE")
    // A supplied contact cell is still validated (exactly-one-primary shape from prepare).
    expect(run(["", "123", "new@acme.test", "", "", ""]).action).toBe("UPDATE")
    // A supplied invalid value still rejects.
    expect(run(["", "123", "not-an-email", "", "", ""]).action).toBe("REJECT")
  })
  it("a new row in UPSERT still runs full create validation (#778)", () => {
    const r = run(["", "", "new@co.test", "", "", ""], { existingKeys: new Set<string>(), matchIds: new Map() })
    expect(r.action).toBe("REJECT")
    expect(r.issues.map((i) => i.code)).toContain("IMPORT_FIELD_INVALID")
  })
  it("a name shared by several parties blocks the row", () => {
    const r = run(["Twin", "", "", "", "", ""])
    expect(r.action).toBe("REJECT")
    expect(r.issues.map((i) => i.code)).toContain("IMPORT_MATCH_CONFLICT")
  })
  it("rejects a bad email", () => {
    expect(run(["New Co", "", "not-an-email", "", "", ""]).action).toBe("REJECT")
  })
})

describe("pickMatch with ambiguous keys", () => {
  it("an ambiguous strong key is a conflict", () => {
    expect(pickMatch(["tax:x"], new Map([["tax:x", AMBIGUOUS_MATCH]])).kind).toBe("conflict")
  })
})
