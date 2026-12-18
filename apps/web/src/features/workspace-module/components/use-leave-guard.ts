// Composition only: registers the screen's guard for its mounted lifetime.
import { useEffect, useRef } from "react"

import { registerLeaveGuard, type LeaveGuard } from "../lib"

/**
 * Register a shell leave guard while this screen is mounted (#622 slice 1, for #624 POS).
 *
 * The POS register will call this with a guard that opens its preserve/park/cancel dialog when
 * the cart is non-empty. The latest guard closure is always the one asked, so a screen may close
 * over current state without re-registering on every render; passing null withdraws the guard.
 */
export function useLeaveGuard(guard: LeaveGuard | null) {
  const guardRef = useRef<LeaveGuard | null>(null)

  useEffect(() => {
    guardRef.current = guard
  }, [guard])

  useEffect(
    () =>
      registerLeaveGuard((intent) =>
        guardRef.current ? guardRef.current(intent) : true
      ),
    []
  )
}
