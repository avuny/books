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
