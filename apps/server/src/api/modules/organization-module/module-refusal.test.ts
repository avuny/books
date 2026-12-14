import { describe, expect, it } from "vitest"

import { messageFor, moduleRefusalBody } from "./module-refusal.js"

describe("module switch refusals (#979)", () => {
  it("carries the module's own blockers when it says it is still in use", () => {
    const blockers = [
      { code: "OPEN_PERIOD", message: "The attendance period is still open." },
      { code: "DRAFT_DOCUMENTS", message: "Three drafts are waiting." },
    ]
    const body = moduleRefusalBody({ ok: false, code: "MODULE_IN_USE", blockers })

    expect(body.code).toBe("MODULE_IN_USE")
    expect(body.blockers).toEqual(blockers)
    expect(body.message).toBe("This module is still in use.")
  })

  it("keeps every other refusal as it was, with no blockers", () => {
    const body = moduleRefusalBody({
      ok: false,
      code: "MODULE_HAS_ENABLED_DEPENDENT",
      module: "hr_leave",
    })

    expect(body.blockers).toBeUndefined()
    expect(body.module).toBe("hr_leave")
    expect(body.message).toBe("Switch hr_leave off first.")
  })

  it("names the dependency to switch on first", () => {
    expect(messageFor("MODULE_BLOCKED_BY_DEPENDENCY", "core")).toBe(
      "Switch core on first."
    )
  })
})
