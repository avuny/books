import { describe, expect, it } from "vitest"
import en from "./locales/en.json" with { type: "json" }
import ar from "./locales/ar.json" with { type: "json" }
import { OperationalBranchErrorCode } from "./errors.js"
import { OPERATIONAL_BRANCH_TYPES, OPERATIONAL_BRANCH_STATUSES } from "./constants.js"

function getLeafPaths(obj: Record<string, unknown>, prefix = ""): string[] {
  const paths: string[] = []
  for (const [key, value] of Object.entries(obj)) {
    const fullPath = prefix ? `${prefix}.${key}` : key
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      paths.push(...getLeafPaths(value as Record<string, unknown>, fullPath))
    } else {
      paths.push(fullPath)
    }
  }
  return paths
}

describe("operational-branch locales", () => {
  it("en.json and ar.json have identical keys", () => {
    expect(getLeafPaths(en).sort()).toEqual(getLeafPaths(ar).sort())
  })

  it("every error code has a message in both languages", () => {
    for (const code of Object.values(OperationalBranchErrorCode)) {
      expect(en.errors[code as keyof typeof en.errors], `en ${code}`).toBeTruthy()
      expect(ar.errors[code as keyof typeof ar.errors], `ar ${code}`).toBeTruthy()
    }
  })

  it("every branch type and status has a label in both languages", () => {
    for (const type of OPERATIONAL_BRANCH_TYPES) {
      expect(en.labels.types[type as keyof typeof en.labels.types]).toBeTruthy()
      expect(ar.labels.types[type as keyof typeof ar.labels.types]).toBeTruthy()
    }
    for (const status of OPERATIONAL_BRANCH_STATUSES) {
      expect(en.labels.statuses[status as keyof typeof en.labels.statuses]).toBeTruthy()
      expect(ar.labels.statuses[status as keyof typeof ar.labels.statuses]).toBeTruthy()
    }
  })
})
