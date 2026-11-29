import { describe, expect, it } from "vitest"
import { accountsDescriptor, categoriesDescriptor, paymentTermsDescriptor, warehousesDescriptor } from "./simple.js"

describe("simple descriptors", () => {
  it("validates through the module create schemas", () => {
    expect(categoriesDescriptor.validate({ name: "Tools" }).ok).toBe(true)
    expect(categoriesDescriptor.validate({}).ok).toBe(false)
    expect(paymentTermsDescriptor.validate({ name: "Net 30", method: "NET_DAYS", days: 30 }).ok).toBe(true)
    expect(accountsDescriptor.validate({ code: "1000", name: "Cash", type: "ASSET" }).ok).toBe(true)
    expect(accountsDescriptor.validate({ code: "1000", name: "Cash", type: "BAD" }).ok).toBe(false)
    expect(warehousesDescriptor.validate({ code: "MAIN", name: "Main" }).ok).toBe(true)
  })
  it("builds case-insensitive natural keys", () => {
    expect(accountsDescriptor.keyOf({ code: " A1 " })).toBe("a1")
    expect(categoriesDescriptor.keyOf({ parentId: null, name: "Tools" })).toBe("|tools")
  })
})

import { DESCRIPTORS } from "./index.js"
import { MODULES } from "@avuny/contracts"
import { ALIAS_ENTITIES } from "../data-exchange.permissions.js"

describe("registry", () => {
  it("uses permission registry module keys that carry the import action", () => {
    for (const d of DESCRIPTORS) {
      const m = (MODULES as Record<string, { actions: Record<string, unknown> }>)[ALIAS_ENTITIES[d.key] ?? d.key]
      expect(m, d.key).toBeDefined()
      expect("import" in m!.actions, d.key).toBe(true)
    }
  })
})
