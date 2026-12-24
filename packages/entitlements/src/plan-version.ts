import { and, desc, eq, inArray } from "drizzle-orm"
import { isFiniteOnlyLimit } from "@avuny/contracts/entitlement"
import { propagatePublish, type PropagateResult } from "./plan-propagation.js"
import {
  catalogFeatures,
  catalogLimits,
  catalogModules,
  planEntitlements,
  planMarketing,
  planPrices,
  planVersions,
  plans,
  type DB,
  type Tx,
} from "@avuny/db"

/**
 * Plan version lifecycle (PLATFORM-ADMIN-SPEC 4.2, Q20, PA-R8 to PA-R10). A plan is edited as a
 * draft version and published. Everything here reads plans, catalog and prices from the database;
 * the only thing the host passes in is the module dependency map, so no product module is named.
 */

export type EntitlementValue = boolean | string | number

export interface DraftEntry {
  key: string
  value: EntitlementValue
}

export interface CatalogSnapshot {
  modules: ReadonlySet<string>
  features: ReadonlyMap<
    string,
    { valueType: string; enumValues: readonly string[] }
  >
  limits: ReadonlySet<string>
}

export type PlanVersionIssueCode =
  "KEY_UNKNOWN" | "VALUE_INVALID" | "DEPENDENCY_MISSING" | "PRICE_REQUIRED"

/**
 * A `warning` is reported by the draft validator and does not stop a publish; an `error` does.
 * Undefined means `error`, so every rule that existed before this type stays blocking.
 */
export type PlanVersionIssueSeverity = "warning" | "error"

export interface PlanVersionIssue {
  code: PlanVersionIssueCode
  key?: string
  message: string
  severity?: PlanVersionIssueSeverity
}

/**
 * Severity of the `PRICE_REQUIRED` rule (#1447, PA-R10).
 *
 * PA-R10 makes an active price a publish requirement, and until the draft-price write landed there
 * was no surface that could enter one - so a purchasable plan could not be published at all. The
 * owner has not ruled whether "purchasable with no price" is a hard publish error or a warning, so
 * it ships as a **warning**: the draft still reports `PRICE_REQUIRED`, and publishing proceeds.
 * Flipping this one constant to `"error"` restores the hard block; that is the whole switch and it
 * is deliberately the only line to change.
 */
export const PRICE_REQUIRED_SEVERITY: PlanVersionIssueSeverity = "warning"

export interface ValidateInput {
  entries: readonly DraftEntry[]
  catalog: CatalogSnapshot
  /** `module.x` -> the `module.y` keys it needs. `core` and other always-on modules are left out. */
  moduleDependsOn: Readonly<Record<string, readonly string[]>>
  isPurchasable: boolean
  activePriceCount: number
}

/** Pure check of a draft before it is published (PA-R8 to PA-R10). */
export function validatePlanVersion(input: ValidateInput): PlanVersionIssue[] {
  const issues: PlanVersionIssue[] = []
  const on = new Set<string>()

  for (const { key, value } of input.entries) {
    if (key.startsWith("module.")) {
      if (!input.catalog.modules.has(key)) {
        issues.push({
          code: "KEY_UNKNOWN",
          key,
          message: `Unknown or retired module ${key}`,
        })
      } else if (typeof value !== "boolean") {
        issues.push({
          code: "VALUE_INVALID",
          key,
          message: `${key} must be true or false`,
        })
      } else if (value) on.add(key)
    } else if (key.startsWith("feature.")) {
      const f = input.catalog.features.get(key)
      if (!f) {
        issues.push({
          code: "KEY_UNKNOWN",
          key,
          message: `Unknown or retired feature ${key}`,
        })
      } else if (
        f.valueType === "boolean"
          ? typeof value !== "boolean"
          : !f.enumValues.includes(String(value))
      ) {
        issues.push({
          code: "VALUE_INVALID",
          key,
          message: `Invalid value for ${key}`,
        })
      }
    } else if (key.startsWith("limit.")) {
      if (!input.catalog.limits.has(key)) {
        issues.push({
          code: "KEY_UNKNOWN",
          key,
          message: `Unknown or retired limit ${key}`,
        })
      } else if (
        typeof value !== "number" ||
        !Number.isInteger(value) ||
        value < (isFiniteOnlyLimit(key) ? 0 : -1)
      ) {
        issues.push({
          code: "VALUE_INVALID",
          key,
          message: `${key} ${isFiniteOnlyLimit(key) ? "must be a whole number, 0 or more. It can never be unlimited" : "must be a whole number, or -1 for unlimited"}`,
        })
      }
    } else {
      issues.push({ code: "KEY_UNKNOWN", key, message: `Unknown key ${key}` })
    }
  }

  for (const key of on) {
    for (const dep of input.moduleDependsOn[key] ?? []) {
      if (!on.has(dep)) {
        issues.push({
          code: "DEPENDENCY_MISSING",
          key,
          message: `${key} needs ${dep}`,
        })
      }
    }
  }

  if (input.isPurchasable && input.activePriceCount === 0) {
    issues.push({
      code: "PRICE_REQUIRED",
      message: "A purchasable plan needs at least one active price",
      severity: PRICE_REQUIRED_SEVERITY,
    })
  }
  return issues
}

export class PlanVersionError extends Error {
  constructor(
    readonly code:
      | "PLAN_NOT_FOUND"
      | "DRAFT_EXISTS"
      | "NO_DRAFT"
      | "VERSION_NOT_FOUND"
      | "INVALID",
    message: string,
    readonly issues: PlanVersionIssue[] = []
  ) {
    super(message)
    this.name = "PlanVersionError"
  }
}

type Exec = DB | Tx

const kindOf = (key: string) =>
  key.split(".")[0] as "module" | "feature" | "limit"

export async function loadCatalogSnapshot(tx: Exec): Promise<CatalogSnapshot> {
  const [m, f, l] = await Promise.all([
    tx
      .select({ key: catalogModules.key })
      .from(catalogModules)
      .where(eq(catalogModules.isActive, true)),
    tx.select().from(catalogFeatures).where(eq(catalogFeatures.isActive, true)),
    tx
      .select({ key: catalogLimits.key })
      .from(catalogLimits)
      .where(eq(catalogLimits.isActive, true)),
  ])
  return {
    modules: new Set(m.map((r) => r.key)),
    features: new Map(
      f.map((r) => [
        r.key,
        { valueType: r.valueType, enumValues: r.enumValues },
      ])
    ),
    limits: new Set(l.map((r) => r.key)),
  }
}

async function getPlan(tx: Exec, planId: string) {
  const [plan] = await tx.select().from(plans).where(eq(plans.id, planId))
  if (!plan) throw new PlanVersionError("PLAN_NOT_FOUND", "Plan not found")
  return plan
}

async function copyVersion(
  tx: Exec,
  fromVersionId: string,
  toVersionId: string
) {
  const ents = await tx
    .select()
    .from(planEntitlements)
    .where(eq(planEntitlements.planVersionId, fromVersionId))
  if (ents.length) {
    await tx.insert(planEntitlements).values(
      ents.map((e) => ({
        planVersionId: toVersionId,
        key: e.key,
        kind: e.kind,
        value: e.value,
      }))
    )
  }
  const prices = await tx
    .select()
    .from(planPrices)
    .where(eq(planPrices.planVersionId, fromVersionId))
  if (prices.length) {
    await tx.insert(planPrices).values(
      prices.map((p) => ({
        planVersionId: toVersionId,
        currency: p.currency,
        interval: p.interval,
        amountMinor: p.amountMinor,
        providerPriceRef: p.providerPriceRef,
        isActive: p.isActive,
      }))
    )
  }
  // Marketing text follows the version the same way a subscription does, so a draft opens on what
  // is published. Without this copy, publishing a draft that never visited the marketing screen
  // would drop the pricing copy the site was rendering.
  const marketing = await tx
    .select()
    .from(planMarketing)
    .where(eq(planMarketing.planVersionId, fromVersionId))
  if (marketing.length) {
    await tx.insert(planMarketing).values(
      marketing.map((m) => ({
        planVersionId: toVersionId,
        tagline: m.tagline,
        badge: m.badge,
        isHighlighted: m.isHighlighted,
        ctaLabel: m.ctaLabel,
        ctaTarget: m.ctaTarget,
        bullets: m.bullets,
      }))
    )
  }
}

/** Opens a draft that starts as a copy of the published version (or empty for a new plan). */
export async function createDraft(
  tx: Exec,
  planId: string
): Promise<{ draftId: string; version: number }> {
  await getPlan(tx, planId)
  const versions = await tx
    .select()
    .from(planVersions)
    .where(eq(planVersions.planId, planId))
    .orderBy(desc(planVersions.version))
  if (versions.some((v) => v.status === "draft")) {
    throw new PlanVersionError("DRAFT_EXISTS", "This plan already has a draft")
  }
  const next = (versions[0]?.version ?? 0) + 1
  const [draft] = await tx
    .insert(planVersions)
    .values({ planId, version: next, status: "draft" })
    .returning()
  const published = versions.find((v) => v.status === "published")
  if (published) await copyVersion(tx, published.id, draft!.id)
  return { draftId: draft!.id, version: next }
}

async function getDraft(tx: Exec, planId: string) {
  const [draft] = await tx
    .select()
    .from(planVersions)
    .where(
      and(eq(planVersions.planId, planId), eq(planVersions.status, "draft"))
    )
  if (!draft) throw new PlanVersionError("NO_DRAFT", "This plan has no draft")
  return draft
}

/** Sets or replaces entries on the draft. Shape is checked at publish, so a draft can be partial. */
export async function setDraftEntries(
  tx: Exec,
  planId: string,
  entries: readonly DraftEntry[]
): Promise<void> {
  const draft = await getDraft(tx, planId)
  for (const e of entries) {
    await tx
      .insert(planEntitlements)
      .values({
        planVersionId: draft.id,
        key: e.key,
        kind: kindOf(e.key),
        value: e.value,
      })
      .onConflictDoUpdate({
        target: [planEntitlements.planVersionId, planEntitlements.key],
        set: { value: e.value },
      })
  }
}

export async function removeDraftEntries(
  tx: Exec,
  planId: string,
  keys: readonly string[]
): Promise<void> {
  if (!keys.length) return
  const draft = await getDraft(tx, planId)
  await tx
    .delete(planEntitlements)
    .where(
      and(
        eq(planEntitlements.planVersionId, draft.id),
        inArray(planEntitlements.key, [...keys])
      )
    )
}

/** One price a draft carries: minor units, no runtime exchange (R19). */
export interface DraftPrice {
  currency: string
  interval: "monthly" | "yearly"
  amountMinor: number
}

/** A draft price to remove: the same row identity without the amount. */
export type DraftPriceKey = Omit<DraftPrice, "amountMinor">

/**
 * Sets or replaces prices on the draft (#1447). Until this existed, `planPrices` could only be
 * written by tests, so a purchasable plan had no way to get the price PA-R10 requires. Upserts on
 * the `(planVersionId, currency, interval)` unique index and sets `isActive`, so a replaced row is
 * live again.
 */
export async function setDraftPrices(
  tx: Exec,
  planId: string,
  prices: readonly DraftPrice[]
): Promise<void> {
  if (!prices.length) return
  const draft = await getDraft(tx, planId)
  for (const p of prices) {
    await tx
      .insert(planPrices)
      .values({
        planVersionId: draft.id,
        currency: p.currency,
        interval: p.interval,
        amountMinor: p.amountMinor,
        isActive: true,
      })
      .onConflictDoUpdate({
        target: [
          planPrices.planVersionId,
          planPrices.currency,
          planPrices.interval,
        ],
        set: { amountMinor: p.amountMinor, isActive: true },
      })
  }
}

/** Removes prices from the draft by currency and interval (#1447). */
export async function removeDraftPrices(
  tx: Exec,
  planId: string,
  prices: readonly DraftPriceKey[]
): Promise<void> {
  if (!prices.length) return
  const draft = await getDraft(tx, planId)
  for (const p of prices) {
    await tx
      .delete(planPrices)
      .where(
        and(
          eq(planPrices.planVersionId, draft.id),
          eq(planPrices.currency, p.currency),
          eq(planPrices.interval, p.interval)
        )
      )
  }
}

export interface PublishOptions {
  publishedBy?: string | null
  reason?: string | null
  /** Move existing subscribers at once, even when they lose something (publish_now, Q20). */
  applyNow?: boolean
  moduleDependsOn: Readonly<Record<string, readonly string[]>>
  now?: Date
}

export async function validateDraft(
  tx: Exec,
  planId: string,
  moduleDependsOn: ValidateInput["moduleDependsOn"]
): Promise<PlanVersionIssue[]> {
  const plan = await getPlan(tx, planId)
  const draft = await getDraft(tx, planId)
  const [entries, prices, catalog] = await Promise.all([
    tx
      .select()
      .from(planEntitlements)
      .where(eq(planEntitlements.planVersionId, draft.id)),
    tx.select().from(planPrices).where(eq(planPrices.planVersionId, draft.id)),
    loadCatalogSnapshot(tx),
  ])
  return validatePlanVersion({
    entries: entries.map((e) => ({ key: e.key, value: e.value })),
    catalog,
    moduleDependsOn,
    isPurchasable: plan.isPurchasable,
    activePriceCount: prices.filter((p) => p.isActive).length,
  })
}

/**
 * Validates and publishes the draft. The previous published version becomes `superseded`. Existing
 * subscriptions stay on the version they were sold (pinned); moving them is the propagation rule
 * (A2-04), not done here.
 */
export async function publishDraft(
  tx: Exec,
  planId: string,
  options: PublishOptions
): Promise<{
  versionId: string
  version: number
  supersededVersionId: string | null
  propagation: PropagateResult
}> {
  const issues = await validateDraft(tx, planId, options.moduleDependsOn)
  const blocking = issues.filter((i) => (i.severity ?? "error") !== "warning")
  if (blocking.length)
    throw new PlanVersionError("INVALID", "The draft has problems", issues)
  const draft = await getDraft(tx, planId)
  const [current] = await tx
    .select()
    .from(planVersions)
    .where(
      and(eq(planVersions.planId, planId), eq(planVersions.status, "published"))
    )
  if (current) {
    await tx
      .update(planVersions)
      .set({ status: "superseded" })
      .where(eq(planVersions.id, current.id))
  }
  await tx
    .update(planVersions)
    .set({
      status: "published",
      publishedAt: options.now ?? new Date(),
      publishedBy: options.publishedBy ?? null,
      reason: options.reason ?? null,
    })
    .where(eq(planVersions.id, draft.id))
  const propagation = await propagatePublish(tx, planId, {
    newVersionId: draft.id,
    previousVersionId: current?.id ?? null,
    applyNow: options.applyNow,
    now: options.now,
  })
  return {
    versionId: draft.id,
    version: draft.version,
    supersededVersionId: current?.id ?? null,
    propagation,
  }
}

/** Rollback publishes an old version again as a new one (the history is kept). */
export async function rollbackToVersion(
  tx: Exec,
  planId: string,
  version: number,
  options: PublishOptions
): Promise<{
  versionId: string
  version: number
  supersededVersionId: string | null
  propagation: PropagateResult
}> {
  const [old] = await tx
    .select()
    .from(planVersions)
    .where(
      and(eq(planVersions.planId, planId), eq(planVersions.version, version))
    )
  if (!old) throw new PlanVersionError("VERSION_NOT_FOUND", "Version not found")
  const { draftId } = await createDraft(tx, planId)
  // createDraft copied the published version; replace it with the old one.
  await tx
    .delete(planEntitlements)
    .where(eq(planEntitlements.planVersionId, draftId))
  await tx.delete(planPrices).where(eq(planPrices.planVersionId, draftId))
  await copyVersion(tx, old.id, draftId)
  return publishDraft(tx, planId, {
    ...options,
    reason: options.reason ?? `Rollback to version ${version}`,
  })
}
