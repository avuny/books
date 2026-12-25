import { and, asc, desc, eq } from "@avuny/db"
import {
  catalogFeatures,
  catalogLimits,
  catalogModules,
  planEntitlements,
  planPrices,
  planVersions,
  plans,
  type DB,
  type PlatformAdmin,
} from "@avuny/db"
import {
  PLATFORM_AUDIT_ACTIONS,
  PlatformManagementErrorCode as MgmtCode,
  PlatformPlanErrorCode as Code,
  type PlatformCatalog,
  type PlatformPlanDetail,
  type PlatformPricingPreview,
  type PlatformPlanListItem,
  type PlatformUpdateCatalogModule,
  type PlatformUpdateDraftInput,
} from "@avuny/contracts/platform-admin"
import { PRODUCT_MODULES, PRODUCT_MODULE_KEYS } from "@avuny/contracts/modules"
import {
  PlanVersionError,
  createDraft,
  previewImpact,
  removeDraftEntries,
  removeDraftPrices,
  rollbackToVersion,
  publishDraft,
  setDraftEntries,
  setDraftPrices,
  validateDraft,
} from "@avuny/entitlements"
import { fail, ok, type Result } from "@avuny/utils"
import { loadEffectivePermissions } from "../platform-auth/platform-auth.middleware.js"
import { writePlatformAudit } from "../platform-auth/platform-auth.audit.js"
import { recomputePublishedSite } from "../platform-site/platform-site.publish.js"
import type { RequestContext } from "../platform-auth/platform-auth.service.js"

/**
 * Plan configurator service (A2-02). Plans, prices and entitlements are data; the platform admin
 * edits a draft and publishes it. The versioning rules live in `@avuny/entitlements`; this file
 * adds permissions-side concerns: audit, DTOs and the host's module dependency map.
 */

/** The host's module dependency map, handed to the entitlements package (PA-R9). */
export const MODULE_DEPENDS_ON: Record<string, string[]> = Object.fromEntries(
  PRODUCT_MODULE_KEYS.filter((k) => PRODUCT_MODULES[k].switchable).map((k) => [
    `module.${k}`,
    PRODUCT_MODULES[k].dependsOn
      .filter((d) => d !== "core")
      .map((d) => `module.${d}`),
  ])
)

type PlanResult<T> = Result<T, Code>

function mapError(e: unknown): PlanResult<never> {
  if (e instanceof PlanVersionError) {
    const error =
      e.code === "INVALID"
        ? Code.PLAN_INVALID
        : (Code[e.code as keyof typeof Code] ?? Code.PLAN_INVALID)
    const detail = e.issues.length
      ? `${e.message}: ${e.issues.map((i) => i.message).join("; ")}`
      : e.message
    return fail({ error, msg: detail })
  }
  throw e
}

/**
 * LR7: the landing pricing section resolves plan prices when the site snapshot is published, so a
 * plan publish has to recompute it or the site keeps showing the old numbers.
 *
 * Best effort and outside the billing transaction on purpose: a landing content problem must never
 * fail or roll back a plan change. When the recompute cannot run, the failure is audited rather than
 * swallowed, so a stale pricing section is visible instead of silent.
 */
async function refreshPublishedSite(
  db: DB,
  admin: PlatformAdmin,
  reason: string,
  ctx: RequestContext
): Promise<void> {
  try {
    const result = await recomputePublishedSite(db, {
      adminId: admin.id,
      reason,
      ipAddress: ctx.ipAddress,
    })
    if (result.success) return
    await writePlatformAudit(db, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.SITE_REPUBLISH_FAILED,
      resource: "platform-site",
      resourceId: "plan-publish",
      after: { error: result.error, message: result.msg },
      ipAddress: ctx.ipAddress,
    })
  } catch (error) {
    await writePlatformAudit(db, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.SITE_REPUBLISH_FAILED,
      resource: "platform-site",
      resourceId: "plan-publish",
      after: {
        error: error instanceof Error ? error.message : "unknown error",
      },
      ipAddress: ctx.ipAddress,
    })
  }
}

export async function listCatalog(db: DB): Promise<PlatformCatalog> {
  const [m, f, l] = await Promise.all([
    db.select().from(catalogModules).orderBy(asc(catalogModules.sort)),
    db.select().from(catalogFeatures).orderBy(asc(catalogFeatures.sort)),
    db.select().from(catalogLimits).orderBy(asc(catalogLimits.sort)),
  ])
  return {
    modules: m.map((r) => ({
      key: r.key,
      label: r.label,
      description: r.description,
      defaultOn: r.defaultOn,
      isActive: r.isActive,
    })),
    features: f.map((r) => ({
      key: r.key,
      label: r.label,
      description: r.description,
      valueType: r.valueType,
      enumValues: r.enumValues,
      isActive: r.isActive,
    })),
    limits: l.map((r) => ({
      key: r.key,
      label: r.label,
      description: r.description,
      unit: r.unit,
      isActive: r.isActive,
    })),
  }
}

/** Published versions of public plans with the catalog rows shown on the pricing page. */
export async function pricingPreview(db: DB): Promise<PlatformPricingPreview> {
  const catalog = await listCatalogRows(db)
  const rows = await db
    .select({ plan: plans, version: planVersions })
    .from(plans)
    .innerJoin(planVersions, eq(planVersions.planId, plans.id))
    .where(and(eq(plans.isPublic, true), eq(planVersions.status, "published")))
    .orderBy(asc(plans.sort), asc(plans.tier))
  const out: PlatformPricingPreview["plans"] = []
  for (const { plan, version } of rows) {
    const [entries, prices] = await Promise.all([
      db
        .select()
        .from(planEntitlements)
        .where(eq(planEntitlements.planVersionId, version.id)),
      db
        .select()
        .from(planPrices)
        .where(
          and(
            eq(planPrices.planVersionId, version.id),
            eq(planPrices.isActive, true)
          )
        ),
    ])
    out.push({
      id: plan.id,
      code: plan.code,
      name: plan.name,
      tier: plan.tier,
      trialDays: plan.trialDays,
      isPurchasable: plan.isPurchasable,
      version: version.version,
      prices: prices.map((p) => ({
        currency: p.currency,
        interval: p.interval,
        amountMinor: p.amountMinor,
      })),
      entries: entries.map((e) => ({ key: e.key, value: e.value })),
    })
  }
  return { rows: catalog, plans: out }
}

async function listCatalogRows(
  db: DB
): Promise<PlatformPricingPreview["rows"]> {
  const [m, f, l] = await Promise.all([
    db.select().from(catalogModules).orderBy(asc(catalogModules.sort)),
    db.select().from(catalogFeatures).orderBy(asc(catalogFeatures.sort)),
    db.select().from(catalogLimits).orderBy(asc(catalogLimits.sort)),
  ])
  return [
    ...m
      .filter((r) => r.isActive && r.showOnPricing)
      .map((r) => ({
        key: r.key,
        label: r.label,
        group: "module" as const,
        valueType: "boolean",
        unit: null,
      })),
    ...f
      .filter((r) => r.isActive && r.showOnPricing)
      .map((r) => ({
        key: r.key,
        label: r.label,
        group: "feature" as const,
        valueType: r.valueType,
        unit: null,
      })),
    ...l
      .filter((r) => r.isActive && r.showOnPricing)
      .map((r) => ({
        key: r.key,
        label: r.label,
        group: "limit" as const,
        valueType: "number",
        unit: r.unit,
      })),
  ]
}

export async function listPlans(db: DB): Promise<PlatformPlanListItem[]> {
  const [rows, versions] = await Promise.all([
    db.select().from(plans).orderBy(asc(plans.sort), asc(plans.tier)),
    db.select().from(planVersions),
  ])
  return rows.map((p) => {
    const own = versions.filter((v) => v.planId === p.id)
    return {
      id: p.id,
      code: p.code,
      name: p.name,
      tier: p.tier,
      isPublic: p.isPublic,
      isPurchasable: p.isPurchasable,
      publishedVersion:
        own.find((v) => v.status === "published")?.version ?? null,
      hasDraft: own.some((v) => v.status === "draft"),
    }
  })
}

export async function getPlan(
  db: DB,
  planId: string
): Promise<PlanResult<PlatformPlanDetail>> {
  const [plan] = await db.select().from(plans).where(eq(plans.id, planId))
  if (!plan) return fail({ error: Code.PLAN_NOT_FOUND, msg: "Plan not found" })
  const versions = await db
    .select()
    .from(planVersions)
    .where(eq(planVersions.planId, planId))
    .orderBy(desc(planVersions.version))
  const entriesOf = async (versionId: string | undefined) =>
    versionId
      ? (
          await db
            .select()
            .from(planEntitlements)
            .where(eq(planEntitlements.planVersionId, versionId))
            .orderBy(asc(planEntitlements.key))
        ).map((e) => ({ key: e.key, value: e.value }))
      : null
  /** Active prices of a version, in the same shape the draft PATCH takes them back (#2095). */
  const pricesOf = async (versionId: string | undefined) =>
    versionId
      ? (
          await db
            .select()
            .from(planPrices)
            .where(
              and(
                eq(planPrices.planVersionId, versionId),
                eq(planPrices.isActive, true)
              )
            )
            .orderBy(asc(planPrices.currency), asc(planPrices.interval))
        ).map((p) => ({
          currency: p.currency,
          interval: p.interval as "monthly" | "yearly",
          amountMinor: p.amountMinor,
        }))
      : null
  const published = versions.find((v) => v.status === "published")
  const draft = versions.find((v) => v.status === "draft")
  return ok({
    data: {
      id: plan.id,
      code: plan.code,
      name: plan.name,
      tier: plan.tier,
      isPublic: plan.isPublic,
      isPurchasable: plan.isPurchasable,
      publishedVersion: published?.version ?? null,
      hasDraft: !!draft,
      versions: versions.map((v) => ({
        version: v.version,
        status: v.status,
        reason: v.reason,
        publishedAt: v.publishedAt?.toISOString() ?? null,
      })),
      published: await entriesOf(published?.id),
      draft: await entriesOf(draft?.id),
      publishedPrices: await pricesOf(published?.id),
      draftPrices: await pricesOf(draft?.id),
    },
  })
}

export async function updateDraft(
  db: DB,
  admin: PlatformAdmin,
  planId: string,
  input: PlatformUpdateDraftInput,
  ctx: RequestContext
): Promise<PlanResult<PlatformPlanDetail>> {
  try {
    await db.transaction(async (tx) => {
      try {
        await createDraft(tx, planId)
      } catch (e) {
        if (!(e instanceof PlanVersionError && e.code === "DRAFT_EXISTS"))
          throw e
      }
      await setDraftEntries(tx, planId, input.set)
      await removeDraftEntries(tx, planId, input.remove)
      await setDraftPrices(tx, planId, input.setPrices)
      await removeDraftPrices(tx, planId, input.removePrices)
      await writePlatformAudit(tx, {
        adminId: admin.id,
        action: PLATFORM_AUDIT_ACTIONS.PLAN_DRAFT_UPDATED,
        resource: "platform-plan",
        resourceId: planId,
        after: {
          set: input.set,
          remove: input.remove,
          setPrices: input.setPrices,
          removePrices: input.removePrices,
        },
        ipAddress: ctx.ipAddress,
      })
    })
  } catch (e) {
    return mapError(e)
  }
  return getPlan(db, planId)
}

export async function validatePlanDraft(db: DB, planId: string) {
  try {
    return ok({
      data: { issues: await validateDraft(db, planId, MODULE_DEPENDS_ON) },
    })
  } catch (e) {
    return mapError(e)
  }
}

export async function planImpact(db: DB, planId: string) {
  try {
    const [plan] = await db
      .select({ id: plans.id })
      .from(plans)
      .where(eq(plans.id, planId))
    if (!plan)
      return fail({ error: Code.PLAN_NOT_FOUND, msg: "Plan not found" })
    const impact = await previewImpact(db, planId)
    if (!impact)
      return fail({ error: Code.NO_DRAFT, msg: "This plan has no draft" })
    return ok({ data: impact })
  } catch (e) {
    return mapError(e)
  }
}

export async function publishPlan(
  db: DB,
  admin: PlatformAdmin,
  planId: string,
  input: { reason?: string; applyNow?: boolean },
  ctx: RequestContext
): Promise<
  Result<
    { version: number; movedNow: number; waitingForRenewal: number },
    Code | typeof MgmtCode.PERMISSION_DENIED
  >
> {
  const reason = input.reason
  const applyNow = input.applyNow === true
  if (applyNow) {
    // Dangerous action (PA-R12 style): its own permission and a reason.
    const own = await loadEffectivePermissions(db, admin.id)
    if (!own.has("publish_now:platform-plan"))
      return fail({
        error: MgmtCode.PERMISSION_DENIED,
        msg: "Applying now needs the publish_now permission",
      })
    if (!reason)
      return fail({
        error: Code.PLAN_INVALID,
        msg: "Applying now needs a reason",
      })
  }
  try {
    const out = await db.transaction(async (tx) => {
      const r = await publishDraft(tx, planId, {
        publishedBy: admin.id,
        reason: reason ?? null,
        applyNow,
        moduleDependsOn: MODULE_DEPENDS_ON,
      })
      await writePlatformAudit(tx, {
        adminId: admin.id,
        action: PLATFORM_AUDIT_ACTIONS.PLAN_PUBLISHED,
        resource: "platform-plan",
        resourceId: planId,
        after: {
          version: r.version,
          reason: reason ?? null,
          applyNow,
          ...r.propagation,
        },
        ipAddress: ctx.ipAddress,
      })
      return r
    })
    // LR7: keep the published site's pricing section in step with the plan tables.
    await refreshPublishedSite(db, admin, `plan ${planId} published`, ctx)
    return ok({ data: { version: out.version, ...out.propagation } })
  } catch (e) {
    return mapError(e)
  }
}

export async function rollbackPlan(
  db: DB,
  admin: PlatformAdmin,
  planId: string,
  version: number,
  reason: string | undefined,
  ctx: RequestContext
): Promise<
  PlanResult<{ version: number; movedNow: number; waitingForRenewal: number }>
> {
  try {
    const out = await db.transaction(async (tx) => {
      const r = await rollbackToVersion(tx, planId, version, {
        publishedBy: admin.id,
        reason: reason ?? null,
        moduleDependsOn: MODULE_DEPENDS_ON,
      })
      await writePlatformAudit(tx, {
        adminId: admin.id,
        action: PLATFORM_AUDIT_ACTIONS.PLAN_ROLLED_BACK,
        resource: "platform-plan",
        resourceId: planId,
        after: { toVersion: version, newVersion: r.version },
        ipAddress: ctx.ipAddress,
      })
      return r
    })
    // A rollback changes which version is published, so the site is stale in the same way.
    await refreshPublishedSite(
      db,
      admin,
      `plan ${planId} rolled back to ${version}`,
      ctx
    )
    return ok({ data: { version: out.version, ...out.propagation } })
  } catch (e) {
    return mapError(e)
  }
}

/** Rename a module and edit its description. Text only: no key, permission or entitlement changes. Audited. */
export async function updateCatalogModule(
  db: DB,
  admin: PlatformAdmin,
  moduleKey: string,
  input: PlatformUpdateCatalogModule,
  ctx: RequestContext
): Promise<Result<PlatformCatalog["modules"][number]>> {
  const [before] = await db
    .select()
    .from(catalogModules)
    .where(eq(catalogModules.moduleKey, moduleKey))
  if (!before)
    return fail({ error: Code.MODULE_NOT_FOUND, msg: "No such module" })
  await db.transaction(async (tx) => {
    await tx
      .update(catalogModules)
      .set({
        label: input.label,
        description: input.description,
        updatedAt: new Date(),
      })
      .where(eq(catalogModules.id, before.id))
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.CATALOG_MODULE_UPDATED,
      resource: "platform-catalog",
      resourceId: before.key,
      before: { label: before.label, description: before.description },
      after: { label: input.label, description: input.description },
      ipAddress: ctx.ipAddress,
    })
  })
  return ok({
    data: {
      key: before.key,
      label: input.label,
      description: input.description,
      defaultOn: before.defaultOn,
      isActive: before.isActive,
    },
  })
}
