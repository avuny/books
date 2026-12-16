import { describe, expect, it } from "vitest"

import { moduleLabel } from "./module-labels"

describe("moduleLabel", () => {
  it("uses the registry's own label in the reader's language", () => {
    expect(moduleLabel("sales_order", "en")).toBe("Sales orders")
    expect(moduleLabel("sales_order", "ar")).toBe("أوامر البيع")
  })

  it("falls back to the key for a module the registry does not know", () => {
    // The registry is the only source of a module label. A key it cannot describe is shown as
    // itself rather than given an invented name.
    expect(moduleLabel("not_a_module", "en")).toBe("not_a_module")
  })
})
