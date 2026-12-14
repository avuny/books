import { describe, expect, it } from "vitest"

import { normalizeStatement } from "./performance-api.js"

describe("normalizeStatement", () => {
  it("maps an allow statement, defaulting resourceId to *", () => {
    expect(
      normalizeStatement({
        resource: "hr-goal",
        action: "list",
      }),
    ).toEqual({
      effect: "allow",
      resource: "hr-goal",
      action: "list",
      resourceId: "*",
    })
  })

  it("keeps a deny effect and an explicit resourceId", () => {
    expect(
      normalizeStatement({
        effect: "deny",
        resource: "hr-review",
        action: "read_all",
        resourceId: "review-1",
      }),
    ).toEqual({
      effect: "deny",
      resource: "hr-review",
      action: "read_all",
      resourceId: "review-1",
    })
  })
})
