import { z } from "@avuny/zod"
import {
  PERMISSION_CATALOG,
  findInvalidStatement,
} from "./permission-catalog.js"
import { evaluate, type PermissionStatement } from "./rbac.js"
import type { SystemRoleDefinition } from "./system-roles.js"

/**
 * Seed change requests (A3-03, decision Q19b). The default grants of the built-in tenant roles
 * live in code (system-roles.ts) and the seed makes the database match. The admin app never edits
 * them live. A change request proposes add/remove operations against one role's code definition,
 * shows the diff and the effective permissions gained or lost, and exports a patch for the
 * registry. Nothing here touches production behavior: only a reviewed code change plus a seed
 * run does (PA-R15).
 */

export const SeedChangeOpSchema = z.object({
  op: z.enum(["add", "remove"]),
  effect: z.enum(["allow", "deny"]),
  resource: z.string().min(1),
  action: z.string().min(1),
  resourceId: z.string().min(1).default("*"),
})
export type SeedChangeOp = z.infer<typeof SeedChangeOpSchema>

export type SeedChangeProblem =
  | { code: "UNKNOWN_STATEMENT"; index: number; reason: string }
  | { code: "ALREADY_PRESENT"; index: number }
  | { code: "NOT_PRESENT"; index: number }

const sameStatement = (a: PermissionStatement, b: SeedChangeOp) =>
  a.effect === b.effect &&
  a.resource === b.resource &&
  a.action === b.action &&
  a.resourceId === b.resourceId

/** Check the operations against the registry and the role's current definition. */
export function validateSeedChange(
  current: readonly PermissionStatement[],
  ops: readonly SeedChangeOp[]
): SeedChangeProblem[] {
  const problems: SeedChangeProblem[] = []
  const working = [...current]
  ops.forEach((op, index) => {
    if (op.op === "add") {
      const bad = findInvalidStatement([op])
      if (bad) {
        problems.push({ code: "UNKNOWN_STATEMENT", index, reason: bad.reason })
        return
      }
      if (working.some((s) => sameStatement(s, op))) {
        problems.push({ code: "ALREADY_PRESENT", index })
        return
      }
      working.push({ ...op } as PermissionStatement)
    } else {
      const at = working.findIndex((s) => sameStatement(s, op))
      if (at < 0) {
        problems.push({ code: "NOT_PRESENT", index })
        return
      }
      working.splice(at, 1)
    }
  })
  return problems
}

/** The statements after the operations. Call validateSeedChange first. */
export function applySeedChange(
  current: readonly PermissionStatement[],
  ops: readonly SeedChangeOp[]
): PermissionStatement[] {
  const working = [...current]
  for (const op of ops) {
    if (op.op === "add") {
      if (!working.some((s) => sameStatement(s, op)))
        working.push({ ...op } as PermissionStatement)
    } else {
      const at = working.findIndex((s) => sameStatement(s, op))
      if (at >= 0) working.splice(at, 1)
    }
  }
  return working
}

export interface EffectiveChange {
  /** "resource:action" pairs a role would hold after the change and does not hold now. */
  gained: string[]
  /** Pairs it holds now and would lose. These are only ever applied by a seed (PA-R15). */
  lost: string[]
}

/** Concrete (resource, action) pairs allowed at collection level, before versus after. */
export function effectiveChange(
  before: readonly PermissionStatement[],
  after: readonly PermissionStatement[]
): EffectiveChange {
  const gained: string[] = []
  const lost: string[] = []
  for (const entry of PERMISSION_CATALOG) {
    for (const action of entry.actions) {
      const req = {
        resource: entry.resource,
        action,
        resourceId: undefined,
      } as never
      const was = evaluate(before, req)
      const will = evaluate(after, req)
      if (!was && will) gained.push(`${entry.resource}:${action}`)
      if (was && !will) lost.push(`${entry.resource}:${action}`)
    }
  }
  return { gained, lost }
}

const quote = (s: string) => JSON.stringify(s)

/** The line as written in system-roles.ts (allow()/deny() helpers, resourceId when narrowed). */
export function renderStatement(s: {
  effect: string
  resource: string
  action: string
  resourceId: string
}): string {
  if (s.resourceId !== "*") {
    return `{ effect: ${quote(s.effect)}, resource: ${quote(s.resource)}, action: ${quote(s.action)}, resourceId: ${quote(s.resourceId)} },`
  }
  return `${s.effect}(${quote(s.resource)}, ${quote(s.action)}),`
}

/**
 * Text a reviewer can apply to system-roles.ts: the changed lines, then the full statements array
 * the role should have afterwards. Pure; the admin app only shows and exports it.
 */
export function renderSeedPatch(
  role: Pick<SystemRoleDefinition, "name" | "statements">,
  ops: readonly SeedChangeOp[]
): string {
  const before = role.statements
  const after = applySeedChange(before, ops)
  const lines = [
    `# packages/contracts/src/role/system-roles.ts, role ${quote(role.name)}`,
    "# Edit the statements array, then run the roles seed. Review the removed lines first:",
    "# the seed deletes them from the role in every organization.",
    "",
  ]
  for (const op of ops) {
    lines.push(`${op.op === "add" ? "+" : "-"}      ${renderStatement(op)}`)
  }
  lines.push("", "# Statements after the change:", "statements: [")
  for (const s of after) lines.push(`  ${renderStatement(s)}`)
  lines.push("],")
  return lines.join("\n")
}
