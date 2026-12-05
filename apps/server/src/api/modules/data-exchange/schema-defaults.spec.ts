import { describe, expect, it } from "vitest"
import { withSchemaDefaults } from "./schema-defaults.js"

describe("withSchemaDefaults", () => {
  it("gives a warehouse row without a type column the schema default, so the insert has a type", () => {
    const out = withSchemaDefaults("warehouse", { code: "W1", name: "Main", city: "Cairo" }) as Record<string, unknown>
    expect(out.type).toBe("physical")
    expect(out.createDefaultLocation).toBe(false)
    expect(out.city).toBe("Cairo")
  })

  it("keeps a type the file does carry", () => {
    const out = withSchemaDefaults("warehouse", { code: "W2", name: "Van", type: "virtual" }) as Record<string, unknown>
    expect(out.type).toBe("virtual")
  })

  it("gives a payment term row without a method the default method and days", () => {
    const out = withSchemaDefaults("payment_term", { name: "Net 10" }) as Record<string, unknown>
    expect(out.method).toBe("NET_DAYS")
    expect(out.days).toBe(0)
  })

  it("returns the input unchanged for an entity without a descriptor", () => {
    const input = { a: 1 }
    expect(withSchemaDefaults("nope", input)).toBe(input)
  })
})
