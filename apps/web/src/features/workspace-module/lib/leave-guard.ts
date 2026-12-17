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

/**
 * Run `navigate` only when every registered guard allows the leave (#622 slice 2).
 *
 * Sidebar navigation and organization switching route through here so a screen holding work
 * (the #624 POS cart) can refuse or settle it first. Returns whether navigation happened;
 * with no guard registered it navigates immediately, exactly as a plain link would.
 */
export async function navigateThroughLeaveGuards(
  intent: LeaveIntent,
  navigate: () => void | Promise<void>
): Promise<boolean> {
  if (!(await runLeaveGuards(intent))) return false
  await navigate()
  return true
}

/** The click facts that decide whether a link click is an ordinary in-app navigation. */
export type LeaveClick = {
  button?: number
  metaKey?: boolean
  ctrlKey?: boolean
  shiftKey?: boolean
  altKey?: boolean
  defaultPrevented?: boolean
}

/**
 * A modified click (new tab/window, download, context menu) is not leaving this screen, so it
 * bypasses the leave guards and keeps plain-link behaviour; so does a click another handler
 * already claimed. Only an ordinary primary click is guarded.
 */
export function bypassesLeaveGuards(click: LeaveClick): boolean {
  return Boolean(
    click.defaultPrevented ||
    (click.button !== undefined && click.button !== 0) ||
    click.metaKey ||
    click.ctrlKey ||
    click.shiftKey ||
    click.altKey
  )
}
