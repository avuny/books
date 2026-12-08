import { and, desc, eq } from "@avuny/db"
import {
  planMarketing,
  planVersions,
  plans,
  type DB,
  type PlatformAdmin,
} from "@avuny/db"
import {
  PLAN_MARKETING_DEFAULTS,
  PLATFORM_AUDIT_ACTIONS,
  PlatformPlanErrorCode as Code,
  PlanMarketingSchema,
  type PlanMarketing,
  type PlanMarketingDto,
  type PutPlanMarketing,
} from "@avuny/contracts/platform-admin"
import { PlanVersionError, createDraft } from "@avuny/entitlements"
import { fail, ok, type Result } from "@avuny/utils"
import { writePlatformAudit } from "../platform-auth/platform-auth.audit.js"
import type { RequestContext } from "../platform-auth/platform-auth.service.js"

/**
 * Plan marketing service (A8-02, landing spec 3.2). The marketing text of a plan version: tagline,
 * badge, highlight, call to action and the catalog keys to feature as bullets.
 *
 * Two rules:
 *
 * - Reads fall back from the draft to the newest published version, so a plan that has never been
 *   drafted still opens on what the site is rendering today. Writes always land on the draft,
 *   creating one when the plan has none, because a published snapshot has to keep rendering the
 *   text it published.
 * - A stored row is parsed against the typed contract on the way out. A row written before the
 *   shape, or by hand, is reported instead of being returned as if it were valid, and it is never
 *   silently replaced with blanks the next save would then write over the real text.
 */

type MarketingResult<T> = Result<T, Code>

const rowToMarketing = (
  row: typeof planMarketing.$inferSelect
): PlanMarketing => ({
  tagline: row.tagline ?? {},
  badge: row.badge ?? {},
  isHighlighted: row.isHighlighted,
  ctaLabel: row.ctaLabel ?? {},
  ctaTarget: row.ctaTarget,
  bullets: row.bullets ?? [],
})

export async function getPlanMarketing(
  db: DB,
  planId: string
): Promise<MarketingResult<PlanMarketingDto>> {
  const [plan] = await db
    .select({ id: plans.id })
    .from(plans)
    .where(eq(plans.id, planId))
  if (!plan) return fail({ error: Code.PLAN_NOT_FOUND, msg: "Plan not found" })

  const versions = await db
    .select()
    .from(planVersions)
    .where(eq(planVersions.planId, planId))
    .orderBy(desc(planVersions.version))
  const version =
    versions.find((v) => v.status === "draft") ??
    versions.find((v) => v.status === "published") ??
    versions[0]
  if (!version)
    return fail({
      error: Code.NO_DRAFT,
      msg: "This plan has no version to read marketing from",
    })

  const [row] = await db
    .select()
    .from(planMarketing)
    .where(eq(planMarketing.planVersionId, version.id))
  if (!row)
    return ok({
      data: {
        planId,
        planVersionId: version.id,
        version: version.version,
        marketing: { ...PLAN_MARKETING_DEFAULTS },
        updatedAt: null,
      },
    })

  const parsed = PlanMarketingSchema.safeParse(rowToMarketing(row))
  if (!parsed.success)
    return fail({
      error: Code.PLAN_INVALID,
      msg: "The stored marketing row does not match the contract",
    })

  return ok({
    data: {
      planId,
      planVersionId: version.id,
      version: version.version,
      marketing: parsed.data,
      updatedAt: row.updatedAt.toISOString(),
    },
  })
}

export async function putPlanMarketing(
  db: DB,
  admin: PlatformAdmin,
  planId: string,
  input: PutPlanMarketing,
  ctx: RequestContext
): Promise<MarketingResult<PlanMarketingDto>> {
  const [plan] = await db
    .select({ id: plans.id })
    .from(plans)
    .where(eq(plans.id, planId))
  if (!plan) return fail({ error: Code.PLAN_NOT_FOUND, msg: "Plan not found" })

  try {
    await db.transaction(async (tx) => {
      try {
        await createDraft(tx, planId)
      } catch (e) {
        if (!(e instanceof PlanVersionError && e.code === "DRAFT_EXISTS"))
          throw e
      }
      const [draft] = await tx
        .select()
        .from(planVersions)
        .where(
          and(eq(planVersions.planId, planId), eq(planVersions.status, "draft"))
        )
      if (!draft)
        throw new PlanVersionError("NO_DRAFT", "This plan has no draft")

      const [before] = await tx
        .select()
        .from(planMarketing)
        .where(eq(planMarketing.planVersionId, draft.id))

      await tx
        .insert(planMarketing)
        .values({
          planVersionId: draft.id,
          tagline: input.tagline,
          badge: input.badge,
          isHighlighted: input.isHighlighted,
          ctaLabel: input.ctaLabel,
          ctaTarget: input.ctaTarget,
          bullets: input.bullets,
        })
        .onConflictDoUpdate({
          target: planMarketing.planVersionId,
          set: {
            tagline: input.tagline,
            badge: input.badge,
            isHighlighted: input.isHighlighted,
            ctaLabel: input.ctaLabel,
            ctaTarget: input.ctaTarget,
            bullets: input.bullets,
            updatedAt: new Date(),
          },
        })

      await writePlatformAudit(tx, {
        adminId: admin.id,
        action: PLATFORM_AUDIT_ACTIONS.PLAN_MARKETING_UPDATED,
        resource: "platform-plan-marketing",
        resourceId: planId,
        before: before ? { marketing: rowToMarketing(before) } : undefined,
        after: { marketing: input },
        ipAddress: ctx.ipAddress,
      })
    })
  } catch (e) {
    if (e instanceof PlanVersionError) {
      const code = (Code as Record<string, string>)[e.code]
      return fail({
        error: (code ?? Code.PLAN_INVALID) as Code,
        msg: e.message,
      })
    }
    throw e
  }

  return getPlanMarketing(db, planId)
}
