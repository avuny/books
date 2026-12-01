import { describe, expect, it } from "vitest"
import { OPPORTUNITY_STAGES } from "./constants.js"
import {
  OPPORTUNITY_STAGE_ORDER,
  isClosableStage,
  isOpenStage,
  isTerminalStage,
  resolveStage,
} from "./stage-resolution.js"

describe("opportunity stage resolution (PIP-P1)", () => {
  it("returns positions 1–6 in seeded order", () => {
    expect(OPPORTUNITY_STAGE_ORDER).toEqual(OPPORTUNITY_STAGES)
    const positions = OPPORTUNITY_STAGES.map(
      (stage) => resolveStage(stage)?.position
    )
    expect(positions).toEqual([1, 2, 3, 4, 5, 6])
  })

  it("returns metadata for every seeded stage", () => {
    expect(resolveStage("PROSPECTING")).toEqual({
      stage: "PROSPECTING",
      position: 1,
      kind: "open",
      isClosable: false,
    })
    expect(resolveStage("NEGOTIATION")).toEqual({
      stage: "NEGOTIATION",
      position: 4,
      kind: "open",
      isClosable: true,
    })
    expect(resolveStage("WON")).toEqual({
      stage: "WON",
      position: 5,
      kind: "terminal",
      isClosable: false,
    })
    expect(resolveStage("LOST")).toEqual({
      stage: "LOST",
      position: 6,
      kind: "terminal",
      isClosable: false,
    })
  })

  it("rejects unknown stages with null, never a default", () => {
    expect(resolveStage("DISCOVERY")).toBeNull()
    expect(resolveStage("won")).toBeNull()
    expect(resolveStage("")).toBeNull()
    expect(resolveStage(undefined)).toBeNull()
    expect(resolveStage(null)).toBeNull()
    expect(resolveStage(3)).toBeNull()
    expect(resolveStage({ stage: "WON" })).toBeNull()
  })

  it("treats the four non-terminal stages as open", () => {
    for (const stage of [
      "PROSPECTING",
      "QUALIFICATION",
      "PROPOSAL",
      "NEGOTIATION",
    ] as const) {
      expect(isOpenStage(stage)).toBe(true)
      expect(isTerminalStage(stage)).toBe(false)
    }
    expect(isOpenStage("WON")).toBe(false)
    expect(isOpenStage("LOST")).toBe(false)
    expect(isOpenStage("DISCOVERY")).toBe(false)
    expect(isOpenStage(undefined)).toBe(false)
  })

  it("treats WON and LOST as terminal", () => {
    expect(isTerminalStage("WON")).toBe(true)
    expect(isTerminalStage("LOST")).toBe(true)
    expect(isTerminalStage("NEGOTIATION")).toBe(false)
    expect(isTerminalStage("DISCOVERY")).toBe(false)
  })

  it("is closable only from NEGOTIATION", () => {
    expect(isClosableStage("NEGOTIATION")).toBe(true)
    for (const stage of [
      "PROSPECTING",
      "QUALIFICATION",
      "PROPOSAL",
      "WON",
      "LOST",
    ] as const) {
      expect(isClosableStage(stage)).toBe(false)
    }
    expect(isClosableStage("DISCOVERY")).toBe(false)
  })
})
