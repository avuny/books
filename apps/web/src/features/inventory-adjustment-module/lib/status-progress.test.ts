import { describe, expect, it } from "vitest"
import { adjustmentProgress } from "./status-progress"

describe("adjustmentProgress", () => {
  it("maps statuses to steps", () => {
    expect(adjustmentProgress("DRAFT").currentIndex).toBe(0)
    expect(adjustmentProgress("CONFIRMED").currentIndex).toBe(1)
  })
  it("marks a cancelled adjustment as stopped", () => {
    expect(adjustmentProgress("CANCELLED").stopped).toBe(true)
  })
})
