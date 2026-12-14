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

  it("gives an item row without a track-inventory column the schema default, so opening stock is accepted", () => {
    const out = withSchemaDefaults("item", {
      name: "Widget",
      categoryId: "11111111-1111-4111-8111-111111111111",
      baseUnitId: "22222222-2222-4222-8222-222222222222",
      openingLocationId: "33333333-3333-4333-8333-333333333333",
      openingQuantity: "12",
      openingCost: "40",
    }) as Record<string, unknown>
    expect(out.isInventoryTracked).toBe(true)
    // The batch flag has no schema default any more: the column default (false) covers a row that
    // does not carry it, and a row that does carry it keeps what the file says.
    expect(out).not.toHaveProperty("isBatchTracked")
    // The flat opening columns are folded into openingStock by the item prepare step.
    const opening = out.openingStock as { lines: Record<string, unknown>[] }
    expect(opening.lines[0]?.locationId).toBe("33333333-3333-4333-8333-333333333333")
    expect(opening.lines[0]?.quantity).toBe("12")
    expect(out.openingLocationId).toBeUndefined()
  })

  it("keeps an explicit isInventoryTracked false, so the opening stock refusal still fires", () => {
    const out = withSchemaDefaults("item", {
      name: "Widget",
      categoryId: "11111111-1111-4111-8111-111111111111",
      baseUnitId: "22222222-2222-4222-8222-222222222222",
      isInventoryTracked: false,
    }) as Record<string, unknown>
    expect(out.isInventoryTracked).toBe(false)
  })

  it("returns the input unchanged for an entity without a descriptor", () => {
    const input = { a: 1 }
    expect(withSchemaDefaults("nope", input)).toBe(input)
  })
})
