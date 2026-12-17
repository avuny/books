import { describe, expect, it, vi } from "vitest"

import {
  bypassesLeaveGuards,
  hasLeaveGuard,
  navigateThroughLeaveGuards,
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

describe("guarded shell navigation (#622 slice 2)", () => {
  it("navigates when no guard is registered", async () => {
    const navigate = vi.fn()
    await expect(
      navigateThroughLeaveGuards(
        { kind: "sidebar-navigation", target: "/organization/org-1/items" },
        navigate
      )
    ).resolves.toBe(true)
    expect(navigate).toHaveBeenCalledTimes(1)
  })

  it("does not navigate when a guard refuses sidebar navigation", async () => {
    const seen: string[] = []
    const unregister = registerLeaveGuard((leave) => {
      seen.push(`${leave.kind}:${leave.target}`)
      return false
    })
    const navigate = vi.fn()
    await expect(
      navigateThroughLeaveGuards(
        { kind: "sidebar-navigation", target: "/organization/org-1/items" },
        navigate
      )
    ).resolves.toBe(false)
    expect(navigate).not.toHaveBeenCalled()
    expect(seen).toEqual(["sidebar-navigation:/organization/org-1/items"])
    unregister()
  })

  it("navigates on org switch when the guard allows it", async () => {
    const unregister = registerLeaveGuard(() => true)
    const navigate = vi.fn()
    await expect(
      navigateThroughLeaveGuards(
        { kind: "org-switch", target: "org-2" },
        navigate
      )
    ).resolves.toBe(true)
    expect(navigate).toHaveBeenCalledTimes(1)
    unregister()
  })

  it("lets modified clicks bypass the guards, guards ordinary clicks", () => {
    expect(bypassesLeaveGuards({ button: 0 })).toBe(false)
    expect(bypassesLeaveGuards({})).toBe(false)
    expect(bypassesLeaveGuards({ button: 0, metaKey: true })).toBe(true)
    expect(bypassesLeaveGuards({ button: 0, ctrlKey: true })).toBe(true)
    expect(bypassesLeaveGuards({ button: 0, shiftKey: true })).toBe(true)
    expect(bypassesLeaveGuards({ button: 0, altKey: true })).toBe(true)
    expect(bypassesLeaveGuards({ button: 1 })).toBe(true)
    expect(bypassesLeaveGuards({ button: 0, defaultPrevented: true })).toBe(
      true
    )
  })
})
