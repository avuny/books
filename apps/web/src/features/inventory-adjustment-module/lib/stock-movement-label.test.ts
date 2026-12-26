import { describe, expect, it } from "vitest"
import { formatStockMovementLabel } from "./stock-movement-label"

/**
 * #1198: the adjustment detail names its posting instead of printing the movement's uuid. The
 * type label is translated by the caller, so these tests pass a stub that stands in for the ar or
 * en copy and assert the shape: source document, type, date, and the shorter form for a movement
 * with no source document. The date itself is asserted by shape, not by locale, because it is
 * rendered in the reader's locale.
 */
describe("formatStockMovementLabel (#1198)", () => {
  const en = (type: string) =>
    type === "adjustment" ? "Inventory Adjustment" : "Purchase"
  const ar = (type: string) => (type === "adjustment" ? "تسوية جردية" : "شراء")

  it("names a movement by its source document, type and posted date", () => {
    const label = formatStockMovementLabel(
      {
        type: "purchase",
        postedAt: "2026-11-21T09:30:00.000Z",
        sourceRef: "GRN-000042",
      },
      en
    )
    const parts = label!.split(" \u00b7 ")
    expect(parts).toHaveLength(3)
    expect(parts[0]).toBe("GRN-000042")
    expect(parts[1]).toBe("Purchase")
    // The posted date, read from the date part in UTC, never shifted by the reader's zone.
    expect(parts[2]).toMatch(/2026/)
    expect(parts[2]).toMatch(/21/)
  })

  it("drops the source document when the movement has none", () => {
    const label = formatStockMovementLabel(
      {
        type: "adjustment",
        postedAt: "2026-11-21T09:30:00.000Z",
        sourceRef: null,
      },
      en
    )
    const parts = label!.split(" \u00b7 ")
    expect(parts).toHaveLength(2)
    expect(parts[0]).toBe("Inventory Adjustment")
    expect(parts[1]).toMatch(/2026/)
  })

  it("follows the reader's language", () => {
    const label = formatStockMovementLabel(
      {
        type: "adjustment",
        postedAt: "2026-11-21T09:30:00.000Z",
        sourceRef: null,
      },
      ar
    )
    expect(label!.split(" \u00b7 ")[0]).toBe("تسوية جردية")
  })

  it("renders the posted date in the reader's locale (#1262)", () => {
    const label = formatStockMovementLabel(
      {
        type: "adjustment",
        postedAt: "2026-11-21T09:30:00.000Z",
        sourceRef: null,
      },
      ar,
      "ar"
    )
    const datePart = label!.split(" \u00b7 ")[1]
    expect(datePart).not.toContain("Nov")
    expect(datePart).toMatch(/2026|٢٠٢٦/)
  })

  it("returns null while nothing has posted", () => {
    expect(formatStockMovementLabel(null, en)).toBeNull()
    expect(formatStockMovementLabel(undefined, en)).toBeNull()
  })
})
