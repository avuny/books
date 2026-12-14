import { describe, expect, it } from "vitest"
import { buildMigrationPackage } from "./migration-package.js"
import { nextPackageStep, openMigrationPackage, resumeIsConsistent } from "./package-open.js"
import { zipStore } from "./export-xlsx.js"

const csv = (s: string) => Buffer.from(s, "utf8")
const pkg = () => {
  const r = buildMigrationPackage("MASTER_DATA", [
    { entity: "item", csv: csv("sku\nA\n"), rowCount: 1 },
    { entity: "unit", csv: csv("code\nEA\n"), rowCount: 1, omitted: [{ code: "COMPAT_FIELD_DROPPED", detail: "x", count: 3 }] },
  ])
  if (!r.ok) throw new Error(r.message)
  return r.zip
}

describe("openMigrationPackage", () => {
  it("opens a built package and orders steps by dependency", () => {
    const r = openMigrationPackage(pkg())
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.steps.map((s) => s.entity)).toEqual(["unit", "item"])
    expect(r.steps[0]!.omittedCount).toBe(3)
    expect(r.steps[1]!.csv.toString()).toBe("sku\nA\n")
  })
  it("rejects garbage bytes and a zip without a manifest", () => {
    expect(openMigrationPackage(Buffer.from("not a zip")).ok).toBe(false)
    const r = openMigrationPackage(zipStore([{ name: "unit.csv", data: csv("a") }]))
    expect(r).toMatchObject({ ok: false, code: "PACKAGE_NO_MANIFEST" })
  })
  it("rejects an invalid manifest and a tampered file", () => {
    expect(openMigrationPackage(zipStore([{ name: "manifest.json", data: csv("{") }]))).toMatchObject({ code: "PACKAGE_MANIFEST_INVALID" })
    expect(openMigrationPackage(zipStore([{ name: "manifest.json", data: csv("{}") }]))).toMatchObject({ code: "PACKAGE_MANIFEST_INVALID" })
    const ok = openMigrationPackage(pkg())
    if (!ok.ok) throw new Error("setup")
    const tampered = zipStore([
      { name: "manifest.json", data: Buffer.from(JSON.stringify(ok.manifest)) },
      { name: "unit.csv", data: csv("code\nHACKED\n") },
      { name: "item.csv", data: csv("sku\nA\n") },
    ])
    const r = openMigrationPackage(tampered)
    expect(r).toMatchObject({ ok: false, code: "PACKAGE_VERIFY_FAILED" })
  })
  it("resumes at the first unfinished entity and refuses a gap", () => {
    const r = openMigrationPackage(pkg())
    if (!r.ok) throw new Error("setup")
    expect(nextPackageStep(r.steps, new Set())!.entity).toBe("unit")
    expect(nextPackageStep(r.steps, new Set(["unit"]))!.entity).toBe("item")
    expect(nextPackageStep(r.steps, new Set(["unit", "item"]))).toBeNull()
    expect(resumeIsConsistent(r.steps, new Set(["unit"]))).toBe(true)
    expect(resumeIsConsistent(r.steps, new Set(["item"]))).toBe(false)
  })
})
