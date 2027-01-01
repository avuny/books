import { and, desc, eq, ilike, isNull, or } from "@avuny/db"
import {
  organizationEntitlements,
  organizations,
  planVersions,
  plans,
  subscriptions,
  type DB,
  type PlatformAdmin,
} from "@avuny/db"
import {
  PLATFORM_AUDIT_ACTIONS,
  PlatformSubscriptionErrorCode as Code,
  type PlatformCancelSubscription,
  type PlatformChangeSubscription,
  type PlatformResumeSubscription,
  type PlatformSubscription,
  type PlatformSubscriptionExport,
  type PlatformSubscriptionExportQuery,
  type PlatformSubscriptionList,
  type PlatformSubscriptionListQuery,
} from "@avuny/contracts/platform-admin"
import { SUBSCRIPTION_LIVE_STATUSES } from "@avuny/contracts/entitlement"
import { assignPlanByAdmin, transitionSubscription } from "@avuny/entitlements"
import { fail, ok, type Result } from "@avuny/utils"
import { buildCsv } from "../../../lib/csv.js"
import { writePlatformAudit } from "../platform-auth/platform-auth.audit.js"
import type { RequestContext } from "../platform-auth/platform-auth.service.js"

type R<T> = Result<T>
const iso = (d: Date | null) => (d ? d.toISOString() : null)
const failCode = (code: string) => fail({ error: code, msg: code })

const columns = {
  id: subscriptions.id,
  orgId: subscriptions.orgId,
  orgName: organizations.name,
  orgCode: organizations.code,
  planId: subscriptions.planId,
  planCode: plans.code,
  planName: plans.name,
  status: subscriptions.status,
  provider: subscriptions.provider,
  trialEndsAt: subscriptions.trialEndsAt,
  currentPeriodEnd: subscriptions.currentPeriodEnd,
  cancelAtPeriodEnd: subscriptions.cancelAtPeriodEnd,
  canceledAt: subscriptions.canceledAt,
  pastDueSince: subscriptions.pastDueSince,
  createdAt: subscriptions.createdAt,
}

const rowsQuery = (db: DB) =>
  db
    .select(columns)
    .from(subscriptions)
    .innerJoin(organizations, eq(organizations.id, subscriptions.orgId))
    .innerJoin(plans, eq(plans.id, subscriptions.planId))

type Row = Awaited<ReturnType<typeof rowsQuery>>[number]
const toDto = (r: Row): PlatformSubscription => ({
  ...r,
  trialEndsAt: iso(r.trialEndsAt),
  currentPeriodEnd: iso(r.currentPeriodEnd),
  canceledAt: iso(r.canceledAt),
  pastDueSince: iso(r.pastDueSince),
  createdAt: r.createdAt.toISOString(),
  source: "subscription",
})

/** The screen's filters, shared with the export so a download matches what is on screen. */
const filters = (query: { status?: string; q?: string }) => {
  const q = query.q?.replace(/[%_]/g, "")
  return and(
    query.status
      ? eq(
          subscriptions.status,
          // The query schema only admits subscription statuses; the DTO allows null for the
          // entitlement-only row, which this filter can never select.
          query.status as NonNullable<PlatformSubscription["status"]>
        )
      : undefined,
    q
      ? or(ilike(organizations.name, `%${q}%`), ilike(organizations.code, `%${q}%`))
      : undefined
  )
}

export async function listPlatformSubscriptions(
  db: DB,
  query: PlatformSubscriptionListQuery
): Promise<R<PlatformSubscriptionList>> {
  const rows = await rowsQuery(db)
    .where(filters(query))
    .orderBy(desc(subscriptions.createdAt))
    .limit(query.limit)
  // Subscriptions first, newest first, then the organizations that have entitlements and no
  // subscription: they have no creation time to sort by, so they follow rather than interleave.
  const entitlements = await entitlementOnlyItems(db, query, query.limit)
  return ok({
    data: { items: [...rows.map(toDto), ...entitlements] },
  })
}

/**
 * The third state (#1446): an organization with an entitlement snapshot and **no** subscription row
 * at all. `rowsQuery` inner-joins `subscriptions`, so these organizations never reach the screen even
 * though their entitlements are live; this query names them.
 *
 * It reads, it does not repair: nothing here writes a subscription row, and `entitlement.drift_check`
 * keeps its job of reporting a snapshot that disagrees with a recomputation without fixing it.
 *
 * The left join plus `is null` is the "no row at all" test. A second subscription cannot duplicate
 * the result, because any subscription row would drop the organization from the join's null side.
 */
export const entitlementOnlyRowsQuery = (db: DB, q?: string) =>
  db
    .select({
      id: organizationEntitlements.id,
      orgId: organizations.id,
      orgName: organizations.name,
      orgCode: organizations.code,
    })
    .from(organizationEntitlements)
    .innerJoin(
      organizations,
      eq(organizations.id, organizationEntitlements.orgId)
    )
    .leftJoin(subscriptions, eq(subscriptions.orgId, organizations.id))
    .where(
      and(
        isNull(subscriptions.id),
        q
          ? or(ilike(organizations.name, `%${q}%`), ilike(organizations.code, `%${q}%`))
          : undefined
      )
    )

type EntitlementOnlyRow = Awaited<
  ReturnType<typeof entitlementOnlyRowsQuery>
>[number]

/**
 * An entitlement-only organization, in the list's row shape. Plan, status and creation time are null
 * rather than invented: the snapshot stores resolved modules, features and limits, not a plan
 * identity or a lifecycle, so there is no plan or status to show and the screen says so instead.
 * `id` is the snapshot's id, which is not a subscription id: the cancel, resume and change actions
 * refuse it with SUBSCRIPTION_NOT_FOUND, and the screen does not offer them.
 */
const toEntitlementOnlyDto = (r: EntitlementOnlyRow): PlatformSubscription => ({
  id: r.id,
  orgId: r.orgId,
  orgName: r.orgName,
  orgCode: r.orgCode,
  planId: null,
  planCode: null,
  planName: null,
  status: null,
  provider: null,
  trialEndsAt: null,
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
  canceledAt: null,
  pastDueSince: null,
  createdAt: null,
  source: "entitlement",
})

const searchTerm = (query: { q?: string }) => query.q?.replace(/[%_]/g, "")

/**
 * The entitlement-only rows for the screen's filters. A status filter is a filter on subscription
 * status and these rows have none, so choosing any status excludes them instead of showing them
 * under a status they do not have.
 */
const entitlementOnlyItems = async (
  db: DB,
  query: PlatformSubscriptionListQuery | PlatformSubscriptionExportQuery,
  limit?: number
): Promise<PlatformSubscription[]> => {
  if (query.status) return []
  const builder = entitlementOnlyRowsQuery(db, searchTerm(query))
  const rows = await (limit === undefined ? builder : builder.limit(limit))
  return rows.map(toEntitlementOnlyDto)
}

/** The export is a file, not a page: it stops at this many rows and reports what it wrote. */
const EXPORT_LIMIT = 5000
const stamp = (d: Date) => d.toISOString().slice(0, 10)

/**
 * CSV of the subscription list under the screen's filters (A7-01c), gated on
 * `read:platform-subscription`: the registry has no separate export action for subscriptions, and
 * copying a list you may already read is the same decision as reading it.
 */
export async function exportPlatformSubscriptions(
  db: DB,
  query: PlatformSubscriptionExportQuery
): Promise<R<PlatformSubscriptionExport>> {
  const rows = await db
    .select({
      ...columns,
      // Read here and not in `columns`: the list DTO is the screen's shape, and the export needs
      // the provider's own reference, which the screen does not show.
      providerSubscriptionRef: subscriptions.providerSubscriptionRef,
      planVersion: planVersions.version,
    })
    .from(subscriptions)
    .innerJoin(organizations, eq(organizations.id, subscriptions.orgId))
    .innerJoin(plans, eq(plans.id, subscriptions.planId))
    .leftJoin(planVersions, eq(planVersions.id, subscriptions.planVersionId))
    .where(filters(query))
    .orderBy(desc(subscriptions.createdAt))
    .limit(EXPORT_LIMIT)
  const entitlements = await entitlementOnlyItems(db, query)
  const content = buildCsv(
    [
      "organization",
      "organization_code",
      "plan",
      "plan_code",
      "plan_version",
      "status",
      "current_period_end",
      "cancel_at_period_end",
      "provider",
      "provider_subscription_ref",
      "created_at",
      // The file matches the screen, so it carries the same third state and the same marker.
      "source",
    ],
    [...rows.map((r) => [
      r.orgName,
      r.orgCode,
      r.planName,
      r.planCode,
      // Null is an unpinned subscription: it follows the plan's published version (Q20).
      r.planVersion ?? "unpinned",
      r.status,
      r.currentPeriodEnd,
      r.cancelAtPeriodEnd ? "yes" : "no",
      r.provider,
      r.providerSubscriptionRef,
      r.createdAt,
      "subscription",
    ]),
      ...entitlements.map((r) => [
        r.orgName,
        r.orgCode,
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "entitlement",
      ]),
    ]
  )
  return ok({
    data: {
      fileName: `platform-subscriptions-${stamp(new Date())}.csv`,
      contentType: "text/csv",
      rowCount: rows.length + entitlements.length,
      content,
    },
  })
}

const getOne = async (db: DB, id: string) => {
  const [row] = await rowsQuery(db).where(eq(subscriptions.id, id))
  return row ? toDto(row) : null
}

type Live = { orgId: string; status: string; cancelAtPeriodEnd: boolean }

async function withLive(
  db: DB,
  id: string,
  fn: (
    tx: Parameters<Parameters<DB["transaction"]>[0]>[0],
    sub: Live
  ) => Promise<string | null>
): Promise<R<PlatformSubscription>> {
  const err = await db.transaction(async (tx) => {
    const [sub] = await tx
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.id, id))
      .for("update")
    if (!sub) return Code.SUBSCRIPTION_NOT_FOUND
    if (!(SUBSCRIPTION_LIVE_STATUSES as readonly string[]).includes(sub.status))
      return Code.SUBSCRIPTION_NOT_LIVE
    return fn(tx, sub)
  })
  if (err) return failCode(err)
  const dto = await getOne(db, id)
  if (dto) return ok({ data: dto })
  return failCode(Code.SUBSCRIPTION_NOT_FOUND)
}

export async function cancelSubscription(
  db: DB,
  admin: PlatformAdmin,
  id: string,
  input: PlatformCancelSubscription,
  ctx: RequestContext
): Promise<R<PlatformSubscription>> {
  return withLive(db, id, async (tx, sub) => {
    const r = await transitionSubscription(
      tx,
      id,
      {
        type: "cancel_requested",
        at: new Date(),
        immediately: input.immediately,
      },
      { cause: "admin_cancel" }
    )
    if (!r.ok)
      return r.code === "INVALID_TRANSITION"
        ? Code.INVALID_TRANSITION
        : Code.SUBSCRIPTION_NOT_FOUND
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.SUBSCRIPTION_CANCELED,
      resource: "platform-subscription",
      resourceId: id,
      before: { status: sub.status },
      after: { immediately: input.immediately, reason: input.reason },
      ipAddress: ctx.ipAddress,
    })
    return null
  })
}

export async function resumeSubscription(
  db: DB,
  admin: PlatformAdmin,
  id: string,
  input: PlatformResumeSubscription,
  ctx: RequestContext
): Promise<R<PlatformSubscription>> {
  return withLive(db, id, async (tx, sub) => {
    if (sub.status !== "canceling" && !sub.cancelAtPeriodEnd)
      return Code.NOTHING_TO_RESUME
    const r = await transitionSubscription(
      tx,
      id,
      { type: "resume_requested", at: new Date() },
      { cause: "admin_resume" }
    )
    if (!r.ok)
      return r.code === "INVALID_TRANSITION"
        ? Code.INVALID_TRANSITION
        : Code.SUBSCRIPTION_NOT_FOUND
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.SUBSCRIPTION_RESUMED,
      resource: "platform-subscription",
      resourceId: id,
      before: { status: sub.status },
      after: { reason: input.reason },
      ipAddress: ctx.ipAddress,
    })
    return null
  })
}

/** Change plan now (no trial, no provider). Replaces the live subscription, so the result is the new one. */
export async function changeSubscriptionPlan(
  db: DB,
  admin: PlatformAdmin,
  id: string,
  input: PlatformChangeSubscription,
  ctx: RequestContext
): Promise<R<PlatformSubscription>> {
  let newId: string | null = null
  const res = await withLive(db, id, async (tx, sub) => {
    const r = await assignPlanByAdmin(tx, {
      orgId: sub.orgId,
      planId: input.planId,
      reason: input.reason,
    })
    if (!r.ok) return r.code
    newId = r.subscriptionId
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.SUBSCRIPTION_CHANGED,
      resource: "platform-subscription",
      resourceId: id,
      after: {
        planId: input.planId,
        reason: input.reason,
        newSubscriptionId: r.subscriptionId,
      },
      ipAddress: ctx.ipAddress,
    })
    return null
  })
  if (!res.success || !newId) return res
  const dto = await getOne(db, newId)
  return dto ? ok({ data: dto }) : res
}
