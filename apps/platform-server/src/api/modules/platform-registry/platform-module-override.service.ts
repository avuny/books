import { eq } from "@avuny/db"
import { moduleOverrides, type DB, type PlatformAdmin } from "@avuny/db"
import {
  MODULE_OVERRIDE_DESCRIPTION_MAX,
  MODULE_OVERRIDE_NAME_MAX,
  PLATFORM_AUDIT_ACTIONS,
  PlatformModuleOverrideErrorCode as Code,
  type ModuleOverride,
  type PlatformModuleOverrideItem,
  type PlatformModuleOverrides,
} from "@avuny/contracts/platform-admin"
import { isKnownModuleKey } from "@avuny/contracts/platform-admin"
import { fail, ok, type Result } from "@avuny/utils"
import type { TranslationErrorCode } from "@avuny/contracts/translations"
import { writePlatformAudit } from "../platform-auth/platform-auth.audit.js"
import type { RequestContext } from "../platform-auth/platform-auth.service.js"
import { planOverrideFieldWrite } from "./platform-override-translations.js"

/**
 * Module display overrides (A3-02 follow-up, PLATFORM-ADMIN-SPEC 6). Stored as data, never touched
 * by the seed. An override can rename a module and give it a description in English and Arabic; it
 * cannot name a module the registry lacks and it has no way to change actions or grants (PA-R15).
 */

type R<T> = Result<T, Code | TranslationErrorCode>

function toItem(
  r: typeof moduleOverrides.$inferSelect
): PlatformModuleOverrideItem {
  return {
    module: r.module,
    nameEn: r.nameEn,
    nameAr: r.nameAr,
    descriptionEn: r.descriptionEn,
    descriptionAr: r.descriptionAr,
    nameTranslations: r.nameTranslations ?? {},
    descriptionTranslations: r.descriptionTranslations ?? {},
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

const isEmpty = (o: {
  nameEn: string | null
  nameAr: string | null
  descriptionEn: string | null
  descriptionAr: string | null
  nameTranslations: Record<string, string>
  descriptionTranslations: Record<string, string>
}) =>
  o.nameEn === null &&
  o.nameAr === null &&
  o.descriptionEn === null &&
  o.descriptionAr === null &&
  Object.keys(o.nameTranslations).length === 0 &&
  Object.keys(o.descriptionTranslations).length === 0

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
  // Dual-write (#2073): legacy columns and translation maps are planned together;
  // a disagreement or a disabled locale refuses the whole write, nothing stored.
  const name = planOverrideFieldWrite({
    base: input.nameEn,
    legacyAr: input.nameAr,
    map: input.nameTranslations,
    maxLength: MODULE_OVERRIDE_NAME_MAX,
    field: "name",
  })
  if (!name.ok) return fail({ error: name.error, msg: name.msg })
  const description = planOverrideFieldWrite({
    base: input.descriptionEn,
    legacyAr: input.descriptionAr,
    map: input.descriptionTranslations,
    maxLength: MODULE_OVERRIDE_DESCRIPTION_MAX,
    field: "description",
  })
  if (!description.ok)
    return fail({ error: description.error, msg: description.msg })
  const planned = {
    nameEn: name.base,
    nameAr: name.legacyAr,
    descriptionEn: description.base,
    descriptionAr: description.legacyAr,
    nameTranslations: name.translations,
    descriptionTranslations: description.translations,
  }
  if (isEmpty(planned)) {
    await removeModuleOverride(db, admin, input.module, ctx)
    return ok({ data: null })
  }
  const values = { ...planned, updatedBy: admin.id }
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
      after: { module: input.module, ...planned },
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
