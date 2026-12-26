// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import {
  hasLeaveGuard,
  runLeaveGuards,
  type LeaveGuard,
  type LeaveIntent,
} from "../lib"
import { useLeaveGuard } from "./use-leave-guard"

afterEach(cleanup)

const intent: LeaveIntent = { kind: "mode-switch", target: "pos" }

function Screen({ guard }: { guard: LeaveGuard | null }) {
  useLeaveGuard(guard)
  return null
}

/**
 * The leave guard's registration wiring (#624 criterion 3, #1893).
 *
 * `leave-guard.ts` is already proven as a pure registration point. What was only ever read, not
 * run, is this hook: that a mounted screen's guard is the one the shell asks, that the latest
 * closure is the one asked after a re-render, and that unmounting withdraws it. The stale-closure
 * case is the one that matters - a guard captured on the first render would answer about an empty
 * cart forever, and a journey through the real app would still pass because the cart is empty on
 * the first render of a fresh session.
 */
describe("useLeaveGuard wiring (#624 criterion 3)", () => {
  it("registers the mounted screen's guard and lets it refuse", async () => {
    const guard: LeaveGuard = () => false
    const { unmount } = render(<Screen guard={guard} />)
    expect(hasLeaveGuard()).toBe(true)
    await expect(runLeaveGuards(intent)).resolves.toBe(false)
    unmount()
    expect(hasLeaveGuard()).toBe(false)
  })

  it("withdraws the guard on unmount so a later leave proceeds", async () => {
    const guard: LeaveGuard = () => false
    const { unmount } = render(<Screen guard={guard} />)
    await expect(runLeaveGuards(intent)).resolves.toBe(false)
    unmount()
    await expect(runLeaveGuards(intent)).resolves.toBe(true)
  })

  it("asks the latest guard closure, not the one from the first render", async () => {
    const refuse: LeaveGuard = () => false
    const allow: LeaveGuard = () => true
    const { rerender } = render(<Screen guard={refuse} />)
    await expect(runLeaveGuards(intent)).resolves.toBe(false)
    rerender(<Screen guard={allow} />)
    await expect(runLeaveGuards(intent)).resolves.toBe(true)
  })

  it("a null guard withdraws rather than refuses", async () => {
    const guard: LeaveGuard = () => false
    const { rerender } = render(<Screen guard={guard} />)
    await expect(runLeaveGuards(intent)).resolves.toBe(false)
    rerender(<Screen guard={null} />)
    await expect(runLeaveGuards(intent)).resolves.toBe(true)
  })
})
