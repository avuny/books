import { describe, expect, it } from "vitest"

import { normalizeAssignedApplication } from "./business-application-api"

const application = {
  applicationId: "11111111-1111-4111-8111-111111111111",
  applicationKey: "general-business",
  applicationNameEn: "General Business",
  applicationNameAr: "أعمال عامة",
  versionId: "22222222-2222-4222-8222-222222222222",
  versionNumber: 1,
  assignedAt: "2026-12-15T00:00:00.000Z",
  source: "creation",
  modes: [],
}

describe("normalizeAssignedApplication", () => {
  it("reads the {data, success} envelope the server sends", () => {
    // `customInstance` resolves with the response body, so this is what the query holds.
    expect(
      normalizeAssignedApplication({ success: true, data: application })
    ).toEqual(application)
  })

  it("rejects the bare application, which is what a double-unwrap produces", () => {
    // The first version of this screen passed `response.data` here, which is the application
    // itself, and the parse failed on every render: the screen showed its error line and the
    // captures job timed out waiting for the heading. Pinning the shape keeps that from returning.
    expect(() => normalizeAssignedApplication(application)).toThrow()
  })
})
