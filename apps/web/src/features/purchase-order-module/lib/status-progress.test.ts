import { describe, expect, it } from "vitest"
import { purchaseOrderProgress } from "./status-progress"

describe("purchaseOrderProgress", () => {
  it("maps statuses to steps", () => {
    expect(purchaseOrderProgress("DRAFT").currentIndex).toBe(0)
    expect(purchaseOrderProgress("CONFIRMED").currentIndex).toBe(1)
    expect(purchaseOrderProgress("IN_TRANSIT").currentIndex).toBe(2)
    expect(purchaseOrderProgress("RECEIVED").currentIndex).toBe(3)
    expect(purchaseOrderProgress("CLOSED").currentIndex).toBe(4)
  })
  it("marks partial and stopped states", () => {
    expect(purchaseOrderProgress("PARTIALLY_SHIPPED")).toMatchObject({
      currentIndex: 2,
      partial: true,
    })
    expect(purchaseOrderProgress("PARTIALLY_RECEIVED")).toMatchObject({
      currentIndex: 3,
      partial: true,
    })
    expect(purchaseOrderProgress("CANCELLED").stopped).toBe(true)
  })
})
