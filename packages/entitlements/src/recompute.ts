import { and, eq, inArray, sql } from "drizzle-orm"
import {
  SUBSCRIPTION_LIVE_STATUSES,
  type AccessState,
  type FeatureState,
  type EntitlementSnapshot,
} from "@avuny/contracts/entitlement"
import {
  addons,
  organizationActivityLogs,
  organizationEntitlementOverrides,
  organizationEntitlements,
  organizationFeatures,
  organizationModules,
  organizations,
  planEntitlements,
  planVersions,
  plans,
  subscriptionAddons,
  subscriptions,
  type DB,
  type Tx,
} from "@avuny/db"
import { OPT_IN_FEATURES } from "@avuny/contracts/entitlement"
import type { ProductModuleKey } from "@avuny/contracts/modules"
import { resolveEntitlements, type ResolverAddon } from "./resolver.js"
import { mergeGenerous } from "./plan-diff.js"
import { loadKeyInfo } from "./plan-keys.js"
import { withTrialEntitlements } from "./trial.js"

/**
 * Snapshot recompute (saas-architecture R5, R8, R22). Call it inside the transaction that changed
 * subscription, add-ons, overrides or switches, so the snapshot and its inputs commit together.
 *
 * Reads the inputs, runs the pure resolver, and stores the result with `version` + 1. When the
 * result equals the stored one nothing is written and the version stays (readers compare versions).
 * Every change writes audit rows: one `entitlement.recomputed` with before and after, and one
 * `entitlement.module_enabled` / `entitlement.module_disabled` per module whose state flipped.
 */

/**
 * The plan an organization uses is the plan on its live subscription, and nothing else (R8).
 *
 * **An organization with no live subscription resolves with no plan entitlements at all**, which
 * the resolver turns into core only. This is the owner's rule, not a coordinator default: the plan
 * grants the modules, so an organization with no plan is granted none (his verified message of
 * 2026-12-08). The behaviour it replaces fell back to the plan flagged
 * `metadata.defaultForNewOrgs`, so a creation path that failed to attach a subscription still
 * handed out that plan's modules and the organisation looked subscribed (#1736). A creation path
 * that cannot attach a subscription now produces an organisation with no access, which is visible
 * and recoverable; before, it produced one that silently worked until something else read the
 * subscription table.
 */

export interface RecomputeOptions {
  now?: Date
  /** Why this recompute runs, stored in the audit metadata (R22). */
  cause: string
  reason?: string
  /** Acting user, when a tenant user caused it. Platform admins are recorded in `reason`/cause. */
  actorId?: string | null
  /** Overrides the stored access state (subscription lifecycle owns it). */
  accessState?: AccessState
  /** Modules whose wind-down is finished (Q6). */
  windDownDone?: ReadonlySet<ProductModuleKey>
  /**
   * Compute and compare, then stop: no snapshot write, no version bump, no audit rows. The drift
   * check (SPEC 10) reports a mismatch for a human; it must not repair it, or the bug that caused
   * the drift disappears with the evidence.
   */
  dryRun?: boolean
}

/** The organization does not exist: refuse before any write (#1514). Callers that read
 * entitlements for an unknown org (the module gate) already treat a failed read as
 * "leave it to the route's own checks"; this keeps that answer without a database error. */
export class EntitlementOrganizationNotFoundError extends Error {
  readonly code = "ENTITLEMENT_ORGANIZATION_NOT_FOUND"
  constructor(orgId: string) {
    super(`Organization ${orgId} does not exist`)
    this.name = "EntitlementOrganizationNotFoundError"
  }
}

export interface RecomputeResult {
  snapshot: EntitlementSnapshot
  /** False when the stored snapshot already matched (no write, no version bump). */
  changed: boolean
  previousVersion: number | null
}

type Stored = Pick<
  EntitlementSnapshot,
  "modules" | "features" | "featureStates" | "limits" | "accessState"
>

const toStored = (s: EntitlementSnapshot): Stored => ({
  modules: s.modules,
  features: s.features,
  featureStates: s.featureStates,
  limits: s.limits,
  accessState: s.accessState,
})

/** Key-order independent JSON: jsonb returns object keys in its own order. */
const canonical = (v: unknown): string =>
  JSON.stringify(v, (_k, val) =>
    val && typeof val === "object" && !Array.isArray(val)
      ? Object.fromEntries(
          Object.entries(val).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        )
      : val
  )

export async function recomputeEntitlements(
  dbOrTx: DB | Tx,
  orgId: string,
  options: RecomputeOptions
): Promise<RecomputeResult> {
  // One transaction (a savepoint when the caller already holds one) so the advisory
  // lock below is held for the whole recompute, not one statement.
  return dbOrTx.transaction((tx) =>
    recomputeInTransaction(tx as Tx, orgId, options)
  )
}

async function recomputeInTransaction(
  tx: Tx,
  orgId: string,
  options: RecomputeOptions
): Promise<RecomputeResult> {
  const now = options.now ?? new Date()

  // Serialize concurrent recomputes of one organization, including the first: an
  // advisory lock on the org id, because the snapshot row lock below locks nothing
  // when no row exists yet and two first recomputes would race the insert (#1514).
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${`entitlement_recompute:${orgId}`}, 0))`
  )

  // Refuse an organization that does not exist before computing or writing: the
  // foreign key must not be the refusal, on a path a stranger can reach by naming
  // a uuid (#1514).
  const [org] = await tx
    .select({ id: organizations.id })
    .from(organizations)
    .where(eq(organizations.id, orgId))
  if (!org) throw new EntitlementOrganizationNotFoundError(orgId)

  // The row lock also guards the version.
  const [prev] = await tx
    .select()
    .from(organizationEntitlements)
    .where(eq(organizationEntitlements.orgId, orgId))
    .for("update")

  // An organization a platform admin suspended is `suspended` whatever the subscription says
  // (#2140). Read here rather than only in the lifecycle path, because a suspension does not
  // produce a lifecycle event: without this, a suspended tenant keeps `full` in its snapshot and
  // every gate downstream believes it.
  const [orgRow] = await tx
    .select({ status: organizations.status })
    .from(organizations)
    .where(eq(organizations.id, orgId))
  const orgSuspended = orgRow?.status === "suspended"

  const [sub] = await tx
    .select({
      id: subscriptions.id,
      planId: subscriptions.planId,
      planVersionId: subscriptions.planVersionId,
      pendingPlanVersionId: subscriptions.pendingPlanVersionId,
      status: subscriptions.status,
      trialEndsAt: subscriptions.trialEndsAt,
    })
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.orgId, orgId),
        inArray(subscriptions.status, [...SUBSCRIPTION_LIVE_STATUSES])
      )
    )

  // No live subscription means no plan. The default-plan fallback that used to sit here is what
  // made an organization with no subscription row resolve to a plan's modules (#1736).
  const [plan] = sub
    ? await tx
        .select({ id: plans.id, code: plans.code })
        .from(plans)
        .where(eq(plans.id, sub.planId))
    : []

  // The subscription's pinned version, else the plan's published version (Q20).
  const [version] = plan
    ? sub?.planVersionId
      ? await tx
          .select({ id: planVersions.id })
          .from(planVersions)
          .where(eq(planVersions.id, sub.planVersionId))
      : await tx
          .select({ id: planVersions.id })
          .from(planVersions)
          .where(
            and(
              eq(planVersions.planId, plan.id),
              eq(planVersions.status, "published")
            )
          )
    : []

  const loadRows = (versionId: string) =>
    tx
      .select({ key: planEntitlements.key, value: planEntitlements.value })
      .from(planEntitlements)
      .where(eq(planEntitlements.planVersionId, versionId))
  let planRows = version ? await loadRows(version.id) : null
  // A change waiting for renewal: show the more generous of the pinned and the pending version.
  if (planRows && sub?.pendingPlanVersionId) {
    const pending = await loadRows(sub.pendingPlanVersionId)
    const toMap = (rows: typeof planRows) =>
      Object.fromEntries(rows!.map((r) => [r.key, r.value]))
    const merged = mergeGenerous(
      toMap(planRows),
      toMap(pending),
      await loadKeyInfo(tx)
    )
    planRows = Object.entries(merged).map(([key, value]) => ({ key, value }))
  }

  // A running trial enables every module and feature, whatever the plan (owner rule 2026-12-03).
  if (
    planRows &&
    sub?.status === "trialing" &&
    sub.trialEndsAt &&
    sub.trialEndsAt > now
  ) {
    planRows = withTrialEntitlements(planRows, await loadKeyInfo(tx))
  }

  const addonRows: ResolverAddon[] = sub
    ? await tx
        .select({
          key: addons.key,
          increment: addons.increment,
          quantity: subscriptionAddons.quantity,
        })
        .from(subscriptionAddons)
        .innerJoin(addons, eq(addons.id, subscriptionAddons.addonId))
        .where(
          and(
            eq(subscriptionAddons.subscriptionId, sub.id),
            eq(addons.isActive, true)
          )
        )
    : []

  const overrideRows = await tx
    .select({
      key: organizationEntitlementOverrides.key,
      value: organizationEntitlementOverrides.value,
      expiresAt: organizationEntitlementOverrides.expiresAt,
    })
    .from(organizationEntitlementOverrides)
    .where(eq(organizationEntitlementOverrides.orgId, orgId))

  const switchRows = await tx
    .select({
      moduleKey: organizationModules.moduleKey,
      enabled: organizationModules.enabled,
    })
    .from(organizationModules)
    .where(eq(organizationModules.orgId, orgId))

  const featureSwitchRows = await tx
    .select({
      key: organizationFeatures.featureKey,
      enabled: organizationFeatures.enabled,
    })
    .from(organizationFeatures)
    .where(eq(organizationFeatures.orgId, orgId))

  const previous = prev ? (prev.resolved as unknown as Stored) : null
  const previousStates = previous
    ? (Object.fromEntries(
        Object.entries(previous.modules).map(([k, m]) => [k, m.state])
      ) as Partial<
        Record<
          ProductModuleKey,
          EntitlementSnapshot["modules"][ProductModuleKey]["state"]
        >
      >)
    : undefined

  const snapshot = resolveEntitlements({
    orgId,
    version: (prev?.version ?? 0) + 1,
    now,
    planEntitlements: planRows,
    addons: addonRows,
    overrides: overrideRows,
    featureSwitches: featureSwitchRows,
    optInFeatures: OPT_IN_FEATURES,
    previousFeatureStates: previous
      ? (previous as { featureStates?: Record<string, FeatureState> })
          .featureStates
      : undefined,
    switches: switchRows.map((s) => ({
      moduleKey: s.moduleKey.replace(/^module\./, "") as ProductModuleKey,
      enabled: s.enabled,
    })),
    accessState: orgSuspended
      ? "suspended"
      : (options.accessState ?? prev?.accessState ?? "full"),
    previousStates,
    windDownDone: options.windDownDone,
  })

  if (
    prev &&
    previous &&
    canonical(toStored(snapshot)) === canonical(previous)
  ) {
    return {
      snapshot: { ...snapshot, version: prev.version },
      changed: false,
      previousVersion: prev.version,
    }
  }

  if (options.dryRun) {
    return { snapshot, changed: true, previousVersion: prev?.version ?? null }
  }

  const resolved = toStored(snapshot)
  await tx
    .insert(organizationEntitlements)
    .values({
      orgId,
      version: snapshot.version,
      resolved: resolved as unknown as Record<string, unknown>,
      accessState: snapshot.accessState,
      computedAt: now,
    })
    .onConflictDoUpdate({
      target: organizationEntitlements.orgId,
      set: {
        version: snapshot.version,
        resolved: resolved as unknown as Record<string, unknown>,
        accessState: snapshot.accessState,
        computedAt: now,
      },
    })

  const flips = previous
    ? (Object.keys(snapshot.modules) as ProductModuleKey[]).filter(
        (k) =>
          (previous.modules[k]?.state === "enabled") !==
          (snapshot.modules[k].state === "enabled")
      )
    : []

  const base = {
    orgId,
    actorId: options.actorId ?? null,
    resource: "entitlement" as const,
    resourceId: orgId,
  }
  await tx.insert(organizationActivityLogs).values([
    {
      ...base,
      action: "entitlement.recomputed" as const,
      metadata: {
        cause: options.cause,
        reason: options.reason ?? null,
        planCode: plan?.code ?? null,
        fromVersion: prev?.version ?? null,
        toVersion: snapshot.version,
        before: previous,
        after: resolved,
      },
    },
    ...flips.map((k) => ({
      ...base,
      action: (snapshot.modules[k].state === "enabled"
        ? "entitlement.module_enabled"
        : "entitlement.module_disabled") as
        "entitlement.module_enabled" | "entitlement.module_disabled",
      metadata: {
        module: k,
        cause: options.cause,
        reason: options.reason ?? null,
        before: previous?.modules[k]?.state ?? null,
        after: snapshot.modules[k].state,
        version: snapshot.version,
      },
    })),
  ])

  return { snapshot, changed: true, previousVersion: prev?.version ?? null }
}

/** Reads the stored snapshot; computes it first when the organization has none yet (R8). */
export async function getEntitlementSnapshot(
  tx: DB | Tx,
  orgId: string
): Promise<EntitlementSnapshot> {
  const [row] = await tx
    .select()
    .from(organizationEntitlements)
    .where(eq(organizationEntitlements.orgId, orgId))
  if (!row)
    return (await recomputeEntitlements(tx, orgId, { cause: "first_read" }))
      .snapshot
  const stored = row.resolved as unknown as Stored
  return {
    orgId,
    version: row.version,
    accessState: row.accessState,
    modules: stored.modules,
    features: stored.features,
    featureStates: stored.featureStates,
    limits: stored.limits,
    computedAt: row.computedAt.toISOString(),
  } as EntitlementSnapshot
}
