import {
  and,
  appTypes,
  asc,
  businessApplications,
  count,
  eq,
  lockOrganization,
  organizationBusinessApplications,
  organizations,
  type DB,
  type PlatformAdmin,
} from "@avuny/db"
import {
  APP_TYPE_NAME_MAX_LENGTH,
  PLATFORM_AUDIT_ACTIONS,
  PlatformAppTypeErrorCode as Code,
  type PlatformAppType,
  type PlatformAppTypeCreate,
  type PlatformAppTypeList,
  type PlatformAppTypeUpdate,
  type PlatformOrganizationAppType,
  type PlatformOrganizationAppTypeResult,
} from "@avuny/contracts/platform-admin"
import { fail, ok, type Result } from "@avuny/utils"
import type { TranslationErrorCode } from "@avuny/contracts/translations"
import { planCatalogFieldWrite } from "../platform-admin/platform-catalog-translations.js"
import { writePlatformAudit } from "../platform-auth/platform-auth.audit.js"
import type { RequestContext } from "../platform-auth/platform-auth.service.js"

/**
 * App types (#1772, slice 2b-1). The category above a business application:
 * ERP, GYM, Dental. Rows, not an enum - an admin creates a type, names it in
 * both languages, deactivates it, and sees it listed with the applications
 * inside it. A type with no applications is a valid state, not an error.
 *
 * The type grants nothing. It constrains which business application an
 * organisation may be given (enforced on assignment in
 * `organization-assignment.service.ts`); the plan still grants modules and
 * the application's modes still decide what appears.
 */

type R<T> = Result<T, Code | TranslationErrorCode>
type Row = typeof appTypes.$inferSelect

const Resource = "platform-app-type"

const toDto = (r: Row, applicationCount: number): PlatformAppType => ({
  id: r.id,
  key: r.key,
  // Map first, legacy column as fallback through the switch (#2073).
  name: { en: r.nameEn, ar: r.nameTranslations?.ar ?? r.nameAr },
  nameTranslations: r.nameTranslations ?? {},
  isActive: r.isActive,
  applicationCount,
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
})

const snapshotOf = (r: Row) => ({
  key: r.key,
  name: { en: r.nameEn, ar: r.nameTranslations?.ar ?? r.nameAr },
  nameTranslations: r.nameTranslations ?? {},
  isActive: r.isActive,
})

async function applicationCountOf(db: DB, appTypeId: string) {
  const [row] = await db
    .select({ n: count() })
    .from(businessApplications)
    .where(eq(businessApplications.appTypeId, appTypeId))
  return Number(row?.n ?? 0)
}

/** Every app type, oldest first, inactive included - the admin list hides nothing. */
export async function listAppTypes(db: DB): Promise<R<PlatformAppTypeList>> {
  const rows = await db
    .select({
      type: appTypes,
      applications: count(businessApplications.id),
    })
    .from(appTypes)
    .leftJoin(
      businessApplications,
      eq(businessApplications.appTypeId, appTypes.id)
    )
    .groupBy(appTypes.id)
    .orderBy(asc(appTypes.createdAt), asc(appTypes.key))
  return ok({
    data: { items: rows.map((r) => toDto(r.type, Number(r.applications))) },
  })
}

export async function createAppType(
  db: DB,
  admin: PlatformAdmin,
  input: PlatformAppTypeCreate,
  ctx: RequestContext
): Promise<R<{ appType: PlatformAppType }>> {
  const existing = await db
    .select({ id: appTypes.id })
    .from(appTypes)
    .where(eq(appTypes.key, input.key))
    .limit(1)
  if (existing.length)
    return fail({
      error: Code.APP_TYPE_CODE_TAKEN,
      msg: `An app type with key ${input.key} already exists`,
    })
  const name = planCatalogFieldWrite({
    base: input.name.en,
    legacyAr: input.name.ar,
    map: input.nameTranslations,
    maxLength: APP_TYPE_NAME_MAX_LENGTH,
    field: "name",
  })
  if (!name.ok) return fail({ error: name.error, msg: name.msg })

  const created = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(appTypes)
      .values({
        key: input.key,
        nameEn: name.base,
        nameAr: name.legacyAr,
        nameTranslations: name.translations,
      })
      .returning()
    if (!row) throw new Error("insert returned no row")
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.APP_TYPE_CREATED,
      resource: Resource,
      resourceId: row.id,
      after: snapshotOf(row),
      ipAddress: ctx.ipAddress,
    })
    return row
  })
  return ok({ data: { appType: toDto(created, 0) } })
}

/** Rename and/or deactivate. The key is the identity and never changes. */
export async function updateAppType(
  db: DB,
  admin: PlatformAdmin,
  appTypeId: string,
  input: PlatformAppTypeUpdate,
  ctx: RequestContext
): Promise<R<{ appType: PlatformAppType }>> {
  const [existing] = await db
    .select()
    .from(appTypes)
    .where(eq(appTypes.id, appTypeId))
    .limit(1)
  if (!existing)
    return fail({ error: Code.APP_TYPE_NOT_FOUND, msg: "App type not found" })
  const name = planCatalogFieldWrite({
    base: input.name.en,
    legacyAr: input.name.ar,
    map: input.nameTranslations,
    existing: existing.nameTranslations ?? {},
    maxLength: APP_TYPE_NAME_MAX_LENGTH,
    field: "name",
  })
  if (!name.ok) return fail({ error: name.error, msg: name.msg })

  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(appTypes)
      .set({
        nameEn: name.base,
        nameAr: name.legacyAr,
        nameTranslations: name.translations,
        isActive: input.isActive,
      })
      .where(eq(appTypes.id, appTypeId))
      .returning()
    if (!row) throw new Error("update returned no row")
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.APP_TYPE_UPDATED,
      resource: Resource,
      resourceId: row.id,
      before: snapshotOf(existing),
      after: snapshotOf(row),
      ipAddress: ctx.ipAddress,
    })
    return row
  })
  return ok({
    data: { appType: toDto(updated, await applicationCountOf(db, appTypeId)) },
  })
}

/**
 * Sets or clears an organisation's app type (#1772).
 *
 * The refusal works in both directions (owner's ruling, 18 Dec 2026):
 * setting a type on an organisation with no active application assignment
 * works normally; setting one on an organisation that already carries an
 * application is refused with `ORGANIZATION_TYPE_CHANGE_UNDEFINED`, because
 * what happens to that assignment on a type change is not defined yet. The
 * refusal is loud on purpose - it is the signal that tells us when the rule
 * is actually needed - and nothing is half-applied.
 */
export async function setOrganizationAppType(
  db: DB,
  admin: PlatformAdmin,
  organizationId: string,
  input: PlatformOrganizationAppType,
  ctx: RequestContext
): Promise<R<PlatformOrganizationAppTypeResult>> {
  return db.transaction(async (tx) => {
    if (!(await lockOrganization(tx, organizationId)))
      return fail({
        error: Code.ORGANIZATION_NOT_FOUND,
        msg: "Organization not found",
      })

    if (input.appTypeId) {
      const [type] = await tx
        .select()
        .from(appTypes)
        .where(eq(appTypes.id, input.appTypeId))
        .limit(1)
      if (!type)
        return fail({
          error: Code.APP_TYPE_NOT_FOUND,
          msg: "App type not found",
        })
      if (!type.isActive)
        return fail({
          error: Code.APP_TYPE_INACTIVE,
          msg: "An inactive app type cannot be given to an organisation",
        })
    }

    const [assigned] = await tx
      .select({ id: organizationBusinessApplications.id })
      .from(organizationBusinessApplications)
      .where(
        and(
          eq(organizationBusinessApplications.organizationId, organizationId),
          eq(organizationBusinessApplications.status, "active")
        )
      )
      .limit(1)
    if (assigned)
      return fail({
        error: Code.ORGANIZATION_TYPE_CHANGE_UNDEFINED,
        msg: "This organisation already carries a business application, and changing its app type is not defined yet",
      })

    const [before] = await tx
      .select({ appTypeId: organizations.appTypeId })
      .from(organizations)
      .where(eq(organizations.id, organizationId))
    await tx
      .update(organizations)
      .set({ appTypeId: input.appTypeId })
      .where(eq(organizations.id, organizationId))
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.ORG_APP_TYPE_SET,
      resource: "platform-organization",
      resourceId: organizationId,
      before: { appTypeId: before?.appTypeId ?? null },
      after: { appTypeId: input.appTypeId },
      ipAddress: ctx.ipAddress,
    })
    return ok({ data: { organizationId, appTypeId: input.appTypeId } })
  })
}
