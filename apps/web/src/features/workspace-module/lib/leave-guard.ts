// UI + validation only. No i18n, API, auth or navigation knowledge.

/**
 * The shell leave-guard registration point (#622 slice 1, for #624 POS).
 *
 * Leaving a screen through the shell — switching App Mode, switching organization, or sidebar
 * navigation — must route through a guard a screen can register, because a screen can hold work
 * that leaving would destroy: #624's POS register needs an explicit preserve/park/cancel dialog
 * before a non-empty cart is left behind. No screen registers a guard yet; the registration point
 * exists now so the POS slice registers one instead of growing its own shell interception.
 *
 * A guard answers whether the leave may proceed. It may ask the user first (a dialog), so it may
 * answer asynchronously. Guards run in registration order and the first refusal stops the leave.
 * A guard that throws refuses: work a screen was protecting must not be lost to a broken guard.
 */
export type LeaveIntent = {
  kind: "mode-switch" | "org-switch" | "sidebar-navigation"
  /** Where the shell is headed: a mode id, an organization id, or a route path. */
  target: string
}

export type LeaveGuard = (intent: LeaveIntent) => boolean | Promise<boolean>

const guards = new Set<LeaveGuard>()

/** Register a leave guard; returns the unregister function for the screen's unmount. */
export function registerLeaveGuard(guard: LeaveGuard): () => void {
  guards.add(guard)
  return () => {
    guards.delete(guard)
  }
}

export function hasLeaveGuard(): boolean {
  return guards.size > 0
}

/** Ask every registered guard, in order. No guard registered means the leave proceeds. */
export async function runLeaveGuards(intent: LeaveIntent): Promise<boolean> {
  for (const guard of [...guards]) {
    try {
      if (!(await guard(intent))) return false
    } catch {
      return false
    }
  }
  return true
}
