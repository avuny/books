import { describe, expect, it } from "vitest"
import { transferProgress } from "./status-progress"

describe("transferProgress", () => {
  it("maps statuses to steps", () => {
    expect(transferProgress("DRAFT").currentIndex).toBe(0)
    expect(transferProgress("IN_TRANSIT").currentIndex).toBe(1)
    expect(transferProgress("RECEIVED").currentIndex).toBe(2)
  })
  it("marks partial and cancelled", () => {
    expect(transferProgress("PARTIALLY_RECEIVED")).toMatchObject({
      currentIndex: 2,
      partial: true,
    })
    expect(transferProgress("CANCELLED").stopped).toBe(true)
  })
})
