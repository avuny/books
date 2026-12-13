import type { PermissionStatement } from "@avuny/contracts"
import { MODE_ACTION, MODE_RESOURCE } from "@avuny/contracts"

/** What the editor lets a person choose for one mode (#735 step b, SPEC 4.6). */
export type ModeAccessChoice = "allow" | "deny" | "inherit"

const isScopedModeStatement = (s: PermissionStatement, modeId: string) =>
  s.resource === MODE_RESOURCE &&
  s.action === MODE_ACTION &&
  s.resourceId === modeId

/**
 * The statement list after choosing a state for one mode.
 *
 * Three rules, and the first two are why this is a function rather than a spread:
 *
 * 1. **Only this mode's own statements are touched.** Everything else — other modes, other
 *    resources, and the wildcard `access:mode` statements — is carried through in its original
 *    order, unchanged. A picker that rebuilt the list would drop grants it never showed, which is
 *    the failure `countHiddenStatements` exists to surface.
 * 2. **A choice replaces, never accumulates.** Choosing Allow over an existing Deny removes the
 *    Deny instead of appending a second statement for the same mode, because the server evaluates
 *    deny-first and the screen would then show a state the role does not have.
 * 3. **Inherit is an absence, not a statement.** It removes this mode's statements and adds
 *    nothing: a member may still reach the mode through another role, and the editor must not
 *    pretend this role denies it.
 *
 * A wildcard `access:mode` statement is deliberately left alone. It applies to every mode, so
 * turning it off is a decision about the whole role, not about the row a person clicked.
 */
export function setModeAccess(
  statements: readonly PermissionStatement[],
  modeId: string,
  choice: ModeAccessChoice
): PermissionStatement[] {
  const kept = statements.filter((s) => !isScopedModeStatement(s, modeId))
  if (choice === "inherit") return kept
  return [
    ...kept,
    {
      effect: choice,
      resource: MODE_RESOURCE,
      action: MODE_ACTION,
      resourceId: modeId,
    } as PermissionStatement,
  ]
}
