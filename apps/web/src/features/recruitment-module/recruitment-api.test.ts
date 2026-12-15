import { describe, expect, it } from "vitest"

import { normalizeStatement } from "./recruitment-api.js"

describe("normalizeStatement", () => {
  it("maps an allow statement, defaulting resourceId to *", () => {
    expect(
      normalizeStatement({
        resource: "hr-job-opening",
        action: "list",
      }),
    ).toEqual({
      effect: "allow",
      resource: "hr-job-opening",
      action: "list",
      resourceId: "*",
    })
  })

  it("keeps a deny effect and an explicit resourceId", () => {
    expect(
      normalizeStatement({
        effect: "deny",
        resource: "hr-offer",
        action: "read_sensitive",
        resourceId: "offer-1",
      }),
    ).toEqual({
      effect: "deny",
      resource: "hr-offer",
      action: "read_sensitive",
      resourceId: "offer-1",
    })
  })
})
