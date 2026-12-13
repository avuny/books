import { describe, expect, it } from "vitest"

import { displayState } from "./role-permissions-field"

/**
 * What the Mode Access row shows for each computed state (#735 step b).
 *
 * The wildcard states matter most: the role has no scoped statement, so the control has to show the
 * effect the server will apply. A row that showed "Inherit" while a role-wide deny closed the mode
 * would tell an editor the opposite of what their role does.
 */
describe("Mode Access row display", () => {
  it("shows a scoped deny and a wildcard deny as Deny", () => {
    expect(displayState("deny")).toBe("deny")
    expect(displayState("wildcard-deny")).toBe("deny")
  })

  it("shows a scoped allow and a wildcard allow as Allow", () => {
    expect(displayState("allow")).toBe("allow")
    expect(displayState("wildcard-allow")).toBe("allow")
  })

  it("shows inherit only when the role says nothing", () => {
    expect(displayState("inherit")).toBe("inherit")
  })
})
