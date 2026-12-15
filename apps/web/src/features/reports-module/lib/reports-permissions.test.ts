import { describe, expect, it } from "vitest"
import {
  parsePermissionKey,
  type PermissionKey,
  type PermissionSnapshot,
} from "@avuny/contracts"

import {
  canExportReport,
  canReadReport,
  deriveReportsAbilities,
} from "./reports-permissions.js"

/**
 * Build a snapshot from "action:resource" keys. parsePermissionKey
 * turns the hyphenated route key into the catalog-typed tokens
 * (snake_case resource) the snapshot stores, so the statements are
 * a valid PermissionSnapshot with no cast (training precedent).
 */
function snapshot(keys: readonly PermissionKey[]): PermissionSnapshot {
  return {
    isOwner: false,
    statements: keys.map((key) => {
      const { action, resource } = parsePermissionKey(key)
      return { effect: "allow" as const, resource, action, resourceId: "*" }
    }),
  }
}

describe("deriveReportsAbilities", () => {
  it("plain read opens the hub only and grants no report data", () => {
    const abilities = deriveReportsAbilities(snapshot(["read:hr-report"]))
    expect(abilities.canReadHub).toBe(true)
    expect(canReadReport(abilities, "headcount")).toBe(false)
    expect(canReadReport(abilities, "payroll_cost")).toBe(false)
    expect(abilities.canCaptureSnapshot).toBe(false)
    expect(abilities.canExport).toBe(false)
  })

  it("derives per-report, capture and export abilities", () => {
    const abilities = deriveReportsAbilities(
      snapshot([
        "read:hr-report",
        "read_headcount:hr-report",
        "read_certificates:hr-report",
        "create:hr-report",
        "export:hr-report",
      ]),
    )
    expect(canReadReport(abilities, "headcount")).toBe(true)
    expect(canReadReport(abilities, "absence")).toBe(false)
    expect(canReadReport(abilities, "certificates")).toBe(true)
    expect(abilities.canCaptureSnapshot).toBe(true)
    // Export needs export:hr-report plus the matching read_* key.
    expect(canExportReport(abilities, "headcount")).toBe(true)
    expect(canExportReport(abilities, "absence")).toBe(false)
  })

  it("payroll cost needs read_payroll_cost and read_sensitive (AC2)", () => {
    const onlyRead = deriveReportsAbilities(
      snapshot(["read_payroll_cost:hr-report", "export:hr-report"]),
    )
    expect(canReadReport(onlyRead, "payroll_cost")).toBe(false)
    expect(canExportReport(onlyRead, "payroll_cost")).toBe(false)

    const onlySensitive = deriveReportsAbilities(
      snapshot(["read_sensitive:hr-report"]),
    )
    expect(canReadReport(onlySensitive, "payroll_cost")).toBe(false)

    const both = deriveReportsAbilities(
      snapshot([
        "read_payroll_cost:hr-report",
        "read_sensitive:hr-report",
        "export:hr-report",
      ]),
    )
    expect(canReadReport(both, "payroll_cost")).toBe(true)
    expect(canExportReport(both, "payroll_cost")).toBe(true)
  })

  it("denies everything on an empty snapshot", () => {
    const abilities = deriveReportsAbilities(snapshot([]))
    expect(Object.values(abilities).every((v) => v === false)).toBe(true)
  })
})
