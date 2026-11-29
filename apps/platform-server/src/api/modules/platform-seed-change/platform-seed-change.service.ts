import { desc, eq } from "@avuny/db"
import {
  seedChangeRequests,
  type DB,
  type PlatformAdmin,
  type SeedChangeRequest,
} from "@avuny/db"
import {
  PLATFORM_AUDIT_ACTIONS,
  PlatformSeedChangeErrorCode as Code,
  type PlatformCreateSeedChange,
  type PlatformRoleDefaults,
  type PlatformSeedChange,
  type PlatformSeedChanges,
} from "@avuny/contracts/platform-admin"
import {
  SYSTEM_ROLES,
  SeedChangeOpSchema,
  applySeedChange,
  effectiveChange,
  renderSeedPatch,
  validateSeedChange,
  type SeedChangeOp,
} from "@avuny/contracts"
import { fail, ok, type Result } from "@avuny/utils"
import { writePlatformAudit } from "../platform-auth/platform-auth.audit.js"
import type { RequestContext } from "../platform-auth/platform-auth.service.js"

/**
 * Seed change requests (A3-03, Q19b). Default grants of built-in tenant roles are owned by code.
 * A request stores proposed operations, and this service shows the diff and exports a patch.
 * It never writes role_permissions or system-roles.ts: nothing is applied silently (PA-R15).
 */

type R<T> = Result<T, Code>

const roleByName = (name: string) => SYSTEM_ROLES.find((r) => r.name === name)

export function getRoleDefaults(): PlatformRoleDefaults {
  return {
    roles: SYSTEM_ROLES.map((r) => ({
      name: r.name,
      description: r.description,
      statements: r.statements.map((s) => ({ ...s })),
    })),
  }
}

/** Recomputed against the current code every time, so a stale request shows its problems. */
export function toDto(row: SeedChangeRequest): PlatformSeedChange {
  const ops = (Array.isArray(row.ops) ? row.ops : []).flatMap((o) => {
    const parsed = SeedChangeOpSchema.safeParse(o)
    return parsed.success ? [parsed.data] : []
  }) as SeedChangeOp[]
  const role = roleByName(row.roleName)
  let gained: string[] = []
  let lost: string[] = []
  let problems: string[] = []
  let patch: string | null = null
  if (!role) {
    problems = [`Role "${row.roleName}" is no longer defined in code`]
  } else {
    problems = validateSeedChange(role.statements, ops).map(
      (p) =>
        `operation ${p.index + 1}: ${p.code}${"reason" in p ? ` (${p.reason})` : ""}`
    )
    if (problems.length === 0) {
      const eff = effectiveChange(
        role.statements,
        applySeedChange(role.statements, ops)
      )
      gained = eff.gained
      lost = eff.lost
      patch = renderSeedPatch(role, ops)
    }
  }
  return {
    id: row.id,
    roleName: row.roleName,
    title: row.title,
    reason: row.reason,
    status: row.status,
    ops,
    gained,
    lost,
    problems,
    patch,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    exportedAt: row.exportedAt?.toISOString() ?? null,
  }
}

export async function listSeedChanges(db: DB): Promise<PlatformSeedChanges> {
  const rows = await db
    .select()
    .from(seedChangeRequests)
    .orderBy(desc(seedChangeRequests.createdAt))
  return { requests: rows.map(toDto) }
}

export async function createSeedChange(
  db: DB,
  admin: PlatformAdmin,
  input: PlatformCreateSeedChange,
  ctx: RequestContext
): Promise<R<PlatformSeedChange>> {
  const role = roleByName(input.roleName)
  if (!role)
    return fail({ error: Code.ROLE_NOT_FOUND, msg: "Unknown built-in role" })
  const problems = validateSeedChange(role.statements, input.ops)
  if (problems.length > 0) {
    return fail({
      error: Code.CHANGE_INVALID,
      msg: problems
        .map(
          (p) =>
            `operation ${p.index + 1}: ${p.code}${"reason" in p ? ` (${p.reason})` : ""}`
        )
        .join("; "),
    })
  }
  const row = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(seedChangeRequests)
      .values({
        roleName: input.roleName,
        title: input.title,
        reason: input.reason,
        ops: input.ops,
        createdBy: admin.id,
      })
      .returning()
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.SEED_CHANGE_CREATED,
      resource: "platform-seed-change",
      resourceId: created!.id,
      after: { roleName: input.roleName, ops: input.ops },
      ipAddress: ctx.ipAddress,
    })
    return created!
  })
  return ok({ data: toDto(row) })
}

async function transition(
  db: DB,
  admin: PlatformAdmin,
  id: string,
  to: "exported" | "closed",
  ctx: RequestContext
): Promise<R<PlatformSeedChange>> {
  const row = await db.transaction(async (tx) => {
    const [found] = await tx
      .select()
      .from(seedChangeRequests)
      .where(eq(seedChangeRequests.id, id))
      .for("update")
    if (!found) return Code.REQUEST_NOT_FOUND
    if (found.status === "closed") return Code.REQUEST_CLOSED
    if (to === "exported" && toDto(found).problems.length > 0)
      return Code.CHANGE_INVALID
    const [updated] = await tx
      .update(seedChangeRequests)
      .set({
        status: to,
        updatedAt: new Date(),
        ...(to === "exported" ? { exportedAt: new Date() } : {}),
      })
      .where(eq(seedChangeRequests.id, id))
      .returning()
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action:
        to === "exported"
          ? PLATFORM_AUDIT_ACTIONS.SEED_CHANGE_EXPORTED
          : PLATFORM_AUDIT_ACTIONS.SEED_CHANGE_CLOSED,
      resource: "platform-seed-change",
      resourceId: id,
      ipAddress: ctx.ipAddress,
    })
    return updated!
  })
  if (typeof row === "string") return fail({ error: row, msg: row })
  return ok({ data: toDto(row) })
}

/** Marks the request exported and returns it with the patch. Applies nothing. */
export const exportSeedChange = (
  db: DB,
  admin: PlatformAdmin,
  id: string,
  ctx: RequestContext
) => transition(db, admin, id, "exported", ctx)

export const closeSeedChange = (
  db: DB,
  admin: PlatformAdmin,
  id: string,
  ctx: RequestContext
) => transition(db, admin, id, "closed", ctx)
