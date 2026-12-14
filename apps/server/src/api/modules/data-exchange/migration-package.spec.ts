import { describe, expect, it } from "vitest"
import { buildMigrationPackage, PACKAGE_SCOPES, verifyManifest, type PackageEntityInput } from "./migration-package.js"

const csv = (s: string) => Buffer.from(s, "utf8")
const input = (entity: PackageEntityInput["entity"], body = "id\n1\n"): PackageEntityInput => ({ entity, csv: csv(body), rowCount: 1 })

describe("migration package", () => {
  it("orders files by dependency and records counts, sizes and checksums (AC21)", () => {
    const r = buildMigrationPackage("MASTER_AND_OPENING", [input("opening_balance"), input("item"), input("unit")])
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.manifest.entities.map((e) => e.entity)).toEqual(["unit", "item", "opening_balance"])
    expect(r.manifest.entities[0]).toMatchObject({ file: "unit.csv", rowCount: 1, bytes: 5 })
    expect(r.manifest.entities[0]!.sha256).toMatch(/^[0-9a-f]{64}$/)
    expect(r.zip.subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 3, 4]))
  })
  it("keeps omissions in the manifest", () => {
    const r = buildMigrationPackage("MASTER_DATA", [{ ...input("item"), omitted: [{ code: "FIELD_FORBIDDEN", detail: "costPrice" }], missingRelations: 2 }])
    expect(r.ok && r.manifest.entities[0]).toMatchObject({ omitted: [{ code: "FIELD_FORBIDDEN" }], missingRelations: 2 })
  })
  it("refuses entities outside the scope and duplicates", () => {
    expect(buildMigrationPackage("MASTER_DATA", [input("sales_order")])).toMatchObject({ ok: false })
    expect(buildMigrationPackage("MASTER_DATA", [input("item"), input("item")])).toMatchObject({ ok: false })
  })
  it("never offers historical posted documents or system records", () => {
    const all = PACKAGE_SCOPES.FULL as readonly string[]
    for (const bad of ["user", "role", "billing", "invoice", "bill"]) expect(all).not.toContain(bad)
  })
  it("verifies checksums, sizes, order and stray files", () => {
    const r = buildMigrationPackage("MASTER_DATA", [input("unit"), input("item", "id\n9\n")])
    if (!r.ok) throw new Error("build")
    const files = new Map([["unit.csv", csv("id\n1\n")], ["item.csv", csv("id\n9\n")]])
    expect(verifyManifest(r.manifest, files)).toEqual({ ok: true })
    const tampered = new Map(files).set("item.csv", csv("id\n8\n"))
    expect(verifyManifest(r.manifest, tampered)).toMatchObject({ ok: false })
    expect(verifyManifest(r.manifest, new Map([["unit.csv", csv("id\n1\n")]]))).toMatchObject({ ok: false })
    expect(verifyManifest(r.manifest, new Map(files).set("extra.csv", csv("x")))).toMatchObject({ ok: false })
    const swapped = { ...r.manifest, entities: [...r.manifest.entities].reverse() }
    expect(verifyManifest(swapped, files)).toMatchObject({ ok: false })
  })
})
