
import { describe, expect, it } from "vitest"

import { normalizeStatement } from "./training-api.js"

describe("normalizeStatement", () => {
  it("maps an allow statement, defaulting resourceId to *", () => {
    expect(
      normalizeStatement({
        resource: "hr-course",
        action: "list",
      }),
    ).toEqual({
      effect: "allow",
      resource: "hr-course",
      action: "list",
      resourceId: "*",
    })
  })

  it("keeps a deny effect and an explicit resourceId", () => {
    expect(
      normalizeStatement({
        effect: "deny",
        resource: "hr-certification",
        action: "update",
        resourceId: "certification-1",
      }),
    ).toEqual({
      effect: "deny",
      resource: "hr-certification",
      action: "update",
      resourceId: "certification-1",
    })
  })
})
