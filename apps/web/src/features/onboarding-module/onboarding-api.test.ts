import { describe, expect, it } from "vitest"

import { normalizeStatement } from "./onboarding-api.js"

describe("normalizeStatement", () => {
  it("maps an allow statement, defaulting resourceId to *", () => {
    expect(
      normalizeStatement({
        resource: "hr-checklist-instance",
        action: "list",
      }),
    ).toEqual({
      effect: "allow",
      resource: "hr-checklist-instance",
      action: "list",
      resourceId: "*",
    })
  })

  it("keeps a deny effect and an explicit resourceId", () => {
    expect(
      normalizeStatement({
        effect: "deny",
        resource: "hr-final-settlement",
        action: "read_sensitive",
        resourceId: "settlement-1",
      }),
    ).toEqual({
      effect: "deny",
      resource: "hr-final-settlement",
      action: "read_sensitive",
      resourceId: "settlement-1",
    })
  })
})
