import type { AppModeDef } from "../modes/types.js"
import { PERMISSION_WILDCARD } from "./constants.js"
import { MODE_ACTION, MODE_RESOURCE } from "./permission-catalog.js"
import type { EffectivePermissions, PermissionStatement } from "./rbac.js"

/**
 * Pure helpers for the role editor's Mode Access section (P2-05/P2-07, SPEC 4.6).
 *
 * The editor shows one row per mode with Inherit / Allow / Deny. "Inherit" is the absence of a
 * statement for that mode: the member may still reach it through another role, so the screen must
 * not pretend the role denies it. These functions only read statements; the editor decides layout
 * and wording, and the server stays authoritative (SPEC 4.4).
 */

/** Every state the editor can show, so the UI and the locale files cannot drift apart. */
export const MODE_ACCESS_STATES = [
  "allow",
  "deny",
  "wildcard-allow",
  "wildcard-deny",
  "inherit",
] as const

export type ModeAccessState = (typeof MODE_ACCESS_STATES)[number]

const isModeStatement = (s: PermissionStatement) =>
  s.resource === MODE_RESOURCE && s.action === MODE_ACTION

/**
 * What this role says about one mode.
 * Deny beats allow whatever its specificity, matching `evaluate`, which returns false on the first
 * applicable deny (`*` in `resourceId` applies to every mode). So every deny is checked before any
 * allow: a `deny access:mode *` plus `allow access:mode inventory` is denied, not allowed.
 * Among allows a scoped statement beats the wildcard.
 */
export function modeAccessState(
  statements: readonly PermissionStatement[],
  modeId: string
): ModeAccessState {
  const modeStatements = statements.filter(isModeStatement)
  const scoped = modeStatements.filter((s) => s.resourceId === modeId)
  const wildcard = modeStatements.filter(
    (s) => s.resourceId === PERMISSION_WILDCARD
  )
  if (scoped.some((s) => s.effect === "deny")) return "deny"
  if (wildcard.some((s) => s.effect === "deny")) return "wildcard-deny"
  if (scoped.some((s) => s.effect === "allow")) return "allow"
  if (wildcard.some((s) => s.effect === "allow")) return "wildcard-allow"
  return "inherit"
}

/** True when the state grants the mode (scoped allow or an allowing wildcard). */
export function grantsMode(state: ModeAccessState): boolean {
  return state === "allow" || state === "wildcard-allow"
}

/** Where a mode-access answer came from, so a caller can explain it rather than guess. */
export type ModeAccessSource = "explicit" | "system-role-default" | "none"

export interface ModeAccessDecision {
  allowed: boolean
  source: ModeAccessSource
}

/**
 * May this member open this mode? (#735 slice 1)
 *
 * `modeAccessState` says what the member's own statements say. This adds the one inference slice 1
 * allows, and nothing else:
 *
 *  - a deny, scoped or wildcard, always wins — the same order `evaluate` uses;
 *  - an explicit allow, scoped or wildcard, is unchanged;
 *  - when the statements say nothing and the member holds **only global system roles**, a mode that
 *    the organization's own assigned applications publish is opened by default. That is the gap
 *    this closes: a system role's statements are code (`system-roles.ts`) and can never name a mode
 *    that exists only in one organization's catalog, so without this a Viewer in such an
 *    organization could not reach a mode it was assigned at all.
 *
 * The default is deliberately narrow. A member holding any custom role gets nothing inferred,
 * because their organization chose their statements. And it grants no business permission:
 * `access:mode` stays navigation-only, so a destination still needs its own resource permission
 * and its entitlement, and an empty mode opens nothing.
 */
export function decideModeAccess(
  statements: readonly PermissionStatement[],
  modeId: string,
  context: { catalogModeIds: readonly string[]; onlySystemRoles: boolean }
): ModeAccessDecision {
  const state = modeAccessState(statements, modeId)
  if (state === "deny" || state === "wildcard-deny")
    return { allowed: false, source: "explicit" }
  if (state === "allow" || state === "wildcard-allow")
    return { allowed: true, source: "explicit" }
  if (context.onlySystemRoles && context.catalogModeIds.includes(modeId))
    return { allowed: true, source: "system-role-default" }
  return { allowed: false, source: "none" }
}

/**
 * `decideModeAccess` for a resolved member. Owners stay implicit full access and a stranger stays
 * refused, exactly as `canAccess` answers for every other key.
 */
export function canAccessMode(
  effective: EffectivePermissions,
  modeId: string,
  catalogModeIds: readonly string[]
): boolean {
  if (effective.kind === "owner") return true
  if (effective.kind === "none") return false
  return decideModeAccess(effective.statements, modeId, {
    catalogModeIds,
    onlySystemRoles: effective.onlySystemRoles === true,
  }).allowed
}

/**
 * One row per mode the organization offers, in catalog order, ready for the editor.
 *
 * The modes are passed in (#1192): they come from `resolveOrganizationModeCatalog`, so the editor
 * shows the organization's own applications and versions rather than a list compiled into the
 * contracts. Nothing here reads a registry.
 */
export function modeAccessRows(
  statements: readonly PermissionStatement[],
  modes: readonly AppModeDef[]
): { modeId: string; state: ModeAccessState }[] {
  return modes.map((mode) => ({
    modeId: mode.id,
    state: modeAccessState(statements, mode.id),
  }))
}

/** Every warning the editor can show; the locale file must carry a message for each. */
export const MODE_ACCESS_WARNING_CODES = [
  "mode_without_destination",
  "permission_without_mode",
] as const

export type ModeAccessWarningCode = (typeof MODE_ACCESS_WARNING_CODES)[number]

export type ModeAccessWarning =
  | { code: "mode_without_destination"; modeId: string }
  | { code: "permission_without_mode"; modeId: string; permissionKey: string }

const collectionAllow = (
  statements: readonly PermissionStatement[],
  permissionKey: string
) => {
  const [action, resource] = permissionKey.split(":")
  const normalized = resource?.replace(/-/g, "_")
  return statements.some(
    (s) =>
      s.effect === "allow" &&
      s.resourceId === PERMISSION_WILDCARD &&
      (s.resource === PERMISSION_WILDCARD || s.resource === normalized) &&
      (s.action === PERMISSION_WILDCARD || s.action === action)
  )
}

/**
 * The two hints the editor shows next to the section (P2-07):
 *  - a mode this role opens but whose pages it could not open anyway, and
 *  - a page this role opens while the mode that contains it stays closed.
 * Both are warnings, not errors: the owner may intend either.
 */
export function modeAccessWarnings(
  statements: readonly PermissionStatement[],
  modes: readonly AppModeDef[]
): ModeAccessWarning[] {
  const warnings: ModeAccessWarning[] = []
  for (const mode of modes) {
    if (mode.status === "planned" || mode.status === "retired") continue
    const open = grantsMode(modeAccessState(statements, mode.id))
    const reachable = mode.destinations.flatMap((d) => {
      const key = d.permissionKeys.find((k) => collectionAllow(statements, k))
      return key ? [{ destinationId: d.id, key }] : []
    })
    if (open && reachable.length === 0) {
      warnings.push({ code: "mode_without_destination", modeId: mode.id })
      continue
    }
    if (!open && reachable.length > 0)
      warnings.push({
        code: "permission_without_mode",
        modeId: mode.id,
        permissionKey: reachable[0]!.key,
      })
  }
  return warnings
}

/** Apply an editor choice to one mode, leaving every other statement untouched. */
export function setModeAccess(
  statements: readonly PermissionStatement[],
  modeId: string,
  choice: "inherit" | "allow" | "deny"
): PermissionStatement[] {
  const rest = statements.filter(
    (s) => !(isModeStatement(s) && s.resourceId === modeId)
  )
  if (choice === "inherit") return rest
  return [
    ...rest,
    {
      effect: choice,
      resource: MODE_RESOURCE,
      action: MODE_ACTION,
      resourceId: modeId,
    } as PermissionStatement,
  ]
}
