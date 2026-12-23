import { and, eq } from "@avuny/db"
import { sidebarOverrides, type DB, type PlatformAdmin } from "@avuny/db"
import {
  PLATFORM_AUDIT_ACTIONS,
  PlatformSidebarOverrideErrorCode as Code,
  type PlatformSidebarOverrideItem,
  type PlatformSidebarOverrides,
} from "@avuny/contracts/platform-admin"
import {
  isKnownSidebarKey,
  isValidGroupMove,
  SIDEBAR_OVERRIDE_LABEL_MAX,
  type SidebarOverride,
  type SidebarOverrideKind,
} from "@avuny/contracts"
import { fail, ok, type Result } from "@avuny/utils"
import type { TranslationErrorCode } from "@avuny/contracts/translations"
import { writePlatformAudit } from "../platform-auth/platform-auth.audit.js"
import type { RequestContext } from "../platform-auth/platform-auth.service.js"
import { planOverrideFieldWrite } from "./platform-override-translations.js"

/**
 * Sidebar override editor (A3-02). Stored as data, never touched by the seed. An override changes
 * label, icon, order or the hidden flag. It cannot name a key the registry lacks and it has no
 * way to grant or remove a permission (PA-R15): the tenant sidebar applies it after the
 * permission gate.
 */

type R<T> = Result<T, Code | TranslationErrorCode>

function toItem(
  r: typeof sidebarOverrides.$inferSelect
): PlatformSidebarOverrideItem {
  return {
    kind: r.kind,
    name: r.name,
    labelEn: r.labelEn,
    labelAr: r.labelAr,
    labelTranslations: r.labelTranslations ?? {},
    icon: r.icon,
    sortOrder: r.sortOrder,
    hidden: r.hidden,
    groupName: r.groupName,
    stale: !isKnownSidebarKey(r.kind, r.name),
    updatedAt: r.updatedAt.toISOString(),
    updatedBy: r.updatedBy,
  }
}

export async function listSidebarOverrides(
  db: DB
): Promise<PlatformSidebarOverrides> {
  const rows = await db.select().from(sidebarOverrides)
  return {
    overrides: rows
      .map(toItem)
      .sort(
        (a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name)
      ),
  }
}

const isEmpty = (
  o: SidebarOverride & { labelTranslations: Record<string, string> }
) =>
  o.labelEn === null &&
  o.labelAr === null &&
  Object.keys(o.labelTranslations).length === 0 &&
  o.icon === null &&
  o.sortOrder === null &&
  o.hidden === null &&
  o.groupName == null

/** Upsert. An override with every field null is the same as removing it. */
export async function setSidebarOverride(
  db: DB,
  admin: PlatformAdmin,
  input: SidebarOverride,
  ctx: RequestContext
): Promise<R<PlatformSidebarOverrideItem | null>> {
  if (!isKnownSidebarKey(input.kind, input.name)) {
    return fail({ error: Code.UNKNOWN_KEY, msg: `Unknown ${input.kind} key` })
  }
  if (!isValidGroupMove(input)) {
    return fail({
      error: Code.UNKNOWN_KEY,
      msg: "A group move needs an option and a registry heading",
    })
  }
  // Dual-write (#2073): legacy columns and the translation map are planned
  // together; a disagreement or a disabled locale refuses the whole write.
  const label = planOverrideFieldWrite({
    base: input.labelEn,
    legacyAr: input.labelAr,
    map: input.labelTranslations,
    maxLength: SIDEBAR_OVERRIDE_LABEL_MAX,
    field: "label",
  })
  if (!label.ok) return fail({ error: label.error, msg: label.msg })
  const planned = {
    ...input,
    labelEn: label.base,
    labelAr: label.legacyAr,
    labelTranslations: label.translations,
  }
  if (isEmpty(planned)) {
    await removeSidebarOverride(db, admin, input.kind, input.name, ctx)
    return ok({ data: null })
  }
  const values = {
    labelEn: planned.labelEn,
    labelAr: planned.labelAr,
    labelTranslations: planned.labelTranslations,
    icon: input.icon,
    sortOrder: input.sortOrder,
    hidden: input.hidden,
    groupName: input.groupName ?? null,
    updatedBy: admin.id,
  }
  const row = await db.transaction(async (tx) => {
    const [saved] = await tx
      .insert(sidebarOverrides)
      .values({ kind: input.kind, name: input.name, ...values })
      .onConflictDoUpdate({
        target: [sidebarOverrides.kind, sidebarOverrides.name],
        set: { ...values, updatedAt: new Date() },
      })
      .returning()
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.SIDEBAR_OVERRIDE_SET,
      resource: "platform-sidebar-override",
      resourceId: `${input.kind}:${input.name}`,
      after: planned,
      ipAddress: ctx.ipAddress,
    })
    return saved!
  })
  return ok({ data: toItem(row) })
}

/** Removing an override restores the registry value (PAC8). */
export async function removeSidebarOverride(
  db: DB,
  admin: PlatformAdmin,
  kind: SidebarOverrideKind,
  name: string,
  ctx: RequestContext
): Promise<R<{ removed: boolean }>> {
  const removed = await db.transaction(async (tx) => {
    const gone = await tx
      .delete(sidebarOverrides)
      .where(
        and(eq(sidebarOverrides.kind, kind), eq(sidebarOverrides.name, name))
      )
      .returning({ id: sidebarOverrides.id })
    if (gone.length === 0) return false
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.SIDEBAR_OVERRIDE_REMOVED,
      resource: "platform-sidebar-override",
      resourceId: `${kind}:${name}`,
      ipAddress: ctx.ipAddress,
    })
    return true
  })
  return removed
    ? ok({ data: { removed: true } })
    : fail({ error: Code.OVERRIDE_NOT_FOUND, msg: "No override for that key" })
}
