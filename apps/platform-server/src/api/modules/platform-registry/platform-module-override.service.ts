import { eq } from "@avuny/db"
import { moduleOverrides, type DB, type PlatformAdmin } from "@avuny/db"
import {
  PLATFORM_AUDIT_ACTIONS,
  PlatformModuleOverrideErrorCode as Code,
  type ModuleOverride,
  type PlatformModuleOverrideItem,
  type PlatformModuleOverrides,
} from "@avuny/contracts/platform-admin"
import { isKnownModuleKey } from "@avuny/contracts/platform-admin"
import { fail, ok, type Result } from "@avuny/utils"
import { writePlatformAudit } from "../platform-auth/platform-auth.audit.js"
import type { RequestContext } from "../platform-auth/platform-auth.service.js"

/**
 * Module display overrides (A3-02 follow-up, PLATFORM-ADMIN-SPEC 6). Stored as data, never touched
 * by the seed. An override can rename a module and give it a description in English and Arabic; it
 * cannot name a module the registry lacks and it has no way to change actions or grants (PA-R15).
 */

type R<T> = Result<T, Code>

function toItem(
  r: typeof moduleOverrides.$inferSelect
): PlatformModuleOverrideItem {
  return {
    module: r.module,
    nameEn: r.nameEn,
    nameAr: r.nameAr,
    descriptionEn: r.descriptionEn,
    descriptionAr: r.descriptionAr,
    stale: !isKnownModuleKey(r.module),
    updatedAt: r.updatedAt.toISOString(),
    updatedBy: r.updatedBy,
  }
}

export async function listModuleOverrides(
  db: DB
): Promise<PlatformModuleOverrides> {
  const rows = await db.select().from(moduleOverrides)
  return {
    overrides: rows
      .map(toItem)
      .sort((a, b) => a.module.localeCompare(b.module)),
  }
}

const isEmpty = (o: ModuleOverride) =>
  o.nameEn === null &&
  o.nameAr === null &&
  o.descriptionEn === null &&
  o.descriptionAr === null

/** Upsert. An override with every field null is the same as removing it. */
export async function setModuleOverride(
  db: DB,
  admin: PlatformAdmin,
  input: ModuleOverride,
  ctx: RequestContext
): Promise<R<PlatformModuleOverrideItem | null>> {
  if (!isKnownModuleKey(input.module)) {
    return fail({
      error: Code.UNKNOWN_MODULE,
      msg: `Unknown module "${input.module}"`,
    })
  }
  if (isEmpty(input)) {
    await removeModuleOverride(db, admin, input.module, ctx)
    return ok({ data: null })
  }
  const values = {
    nameEn: input.nameEn,
    nameAr: input.nameAr,
    descriptionEn: input.descriptionEn,
    descriptionAr: input.descriptionAr,
    updatedBy: admin.id,
  }
  const row = await db.transaction(async (tx) => {
    const [saved] = await tx
      .insert(moduleOverrides)
      .values({ module: input.module, ...values })
      .onConflictDoUpdate({
        target: moduleOverrides.module,
        set: { ...values, updatedAt: new Date() },
      })
      .returning()
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.MODULE_OVERRIDE_SET,
      resource: "platform-module-override",
      resourceId: input.module,
      after: input,
      ipAddress: ctx.ipAddress,
    })
    return saved!
  })
  return ok({ data: toItem(row) })
}

/** Removing an override restores the registry value (PAC8). */
export async function removeModuleOverride(
  db: DB,
  admin: PlatformAdmin,
  module: string,
  ctx: RequestContext
): Promise<R<{ removed: boolean }>> {
  const removed = await db.transaction(async (tx) => {
    const gone = await tx
      .delete(moduleOverrides)
      .where(eq(moduleOverrides.module, module))
      .returning({ id: moduleOverrides.id })
    if (gone.length === 0) return false
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.MODULE_OVERRIDE_REMOVED,
      resource: "platform-module-override",
      resourceId: module,
      ipAddress: ctx.ipAddress,
    })
    return true
  })
  return removed
    ? ok({ data: { removed: true } })
    : fail({
        error: Code.OVERRIDE_NOT_FOUND,
        msg: "No override for that module",
      })
}
