import { describe, expect, it } from "vitest"

import { AssignedBusinessApplicationSchema } from "./schemas.js"

const assigned = {
  applicationId: "11111111-1111-4111-8111-111111111111",
  applicationKey: "general-business",
  applicationNameEn: "General Business",
  applicationNameAr: "أعمال عامة",
  versionId: "22222222-2222-4222-8222-222222222222",
  versionNumber: 1,
  assignedAt: "2026-12-15T00:00:00.000Z",
  modes: [],
}

describe("AssignedBusinessApplicationSchema", () => {
  it("accepts every origin the assignment table can hold", () => {
    for (const source of ["admin", "backfill", "creation"]) {
      expect(
        AssignedBusinessApplicationSchema.parse({ ...assigned, source }).source
      ).toBe(source)
    }
  })

  it("rejects an origin it cannot name rather than letting a caller guess", () => {
    // `creation` was added with #1551 and a tenant screen must not report it as `admin`. The same
    // rule has to hold for anything else: an unknown origin fails the parse instead of arriving at
    // a screen that has to invent a label for it.
    expect(() =>
      AssignedBusinessApplicationSchema.parse({ ...assigned, source: "imported" })
    ).toThrow()
  })
})
