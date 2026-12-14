import { describe, expect, it } from "vitest"
import { salesOrderProgress } from "./status-progress"

describe("salesOrderProgress", () => {
  it("maps statuses to steps", () => {
    expect(salesOrderProgress("DRAFT").currentIndex).toBe(0)
    expect(salesOrderProgress("CONFIRMED").currentIndex).toBe(1)
    expect(salesOrderProgress("CLOSED").currentIndex).toBe(2)
  })
  it("marks a cancelled order as stopped", () => {
    expect(salesOrderProgress("CANCELLED").stopped).toBe(true)
  })
})
