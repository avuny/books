import { describe, expect, it } from "vitest"

import {
  hasLeaveGuard,
  registerLeaveGuard,
  runLeaveGuards,
} from "./leave-guard"

const intent = { kind: "mode-switch", target: "inventory" } as const

describe("leave guard registry (#622 slice 1, for #624)", () => {
  it("lets the leave proceed when no screen registered a guard", async () => {
    expect(hasLeaveGuard()).toBe(false)
    await expect(runLeaveGuards(intent)).resolves.toBe(true)
  })

  it("stops the leave when a guard refuses, and unregisters on cleanup", async () => {
    const unregister = registerLeaveGuard(() => false)
    expect(hasLeaveGuard()).toBe(true)
    await expect(runLeaveGuards(intent)).resolves.toBe(false)
    unregister()
    expect(hasLeaveGuard()).toBe(false)
    await expect(runLeaveGuards(intent)).resolves.toBe(true)
  })

  it("runs guards in registration order and stops at the first refusal", async () => {
    const seen: string[] = []
    const unregisterFirst = registerLeaveGuard(async (leave) => {
      seen.push(`first:${leave.kind}:${leave.target}`)
      return false
    })
    const unregisterSecond = registerLeaveGuard(() => {
      seen.push("second")
      return true
    })
    await expect(runLeaveGuards(intent)).resolves.toBe(false)
    expect(seen).toEqual(["first:mode-switch:inventory"])
    unregisterFirst()
    unregisterSecond()
  })

  it("refuses the leave when a guard throws", async () => {
    const unregister = registerLeaveGuard(() => {
      throw new Error("dialog failed")
    })
    await expect(runLeaveGuards(intent)).resolves.toBe(false)
    unregister()
  })
})
