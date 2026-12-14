import { and, desc, eq, gte, inArray, isNull, lte, sql } from "@avuny/db"
import {
  payments,
  planPrices,
  planVersions,
  plans,
  providerEvents,
  scheduledJobRuns,
  scheduledJobs,
  subscriptions,
  type DB,
} from "@avuny/db"
import type { PlatformDashboard } from "@avuny/contracts/platform-admin"
import { ok, type Result } from "@avuny/utils"

/**
 * Dashboard metrics (PLATFORM-ADMIN-SPEC 5.1, A7-01). Read only, aggregates only, computed from
 * tables rather than from a provider so manual-transfer customers count like everyone else.
 *
 * There is no subscription history table, so two of these are stated as what the current rows can
 * prove rather than as a time series:
 * - a trial "converted" when it ended inside the window and the subscription is still live;
 * - "live at the window start" is subscriptions created before the window that are live now, plus
 *   the ones that ended inside it. A subscription that both started and ended inside the window is
 *   counted in neither, which is what keeps the churn rate from dividing by a smaller base than
 *   the one it is measuring against.
 */

const DAY = 86_400_000
/** Statuses that mean someone is paying, as opposed to trialing or already gone. */
const PAYING = ["active", "past_due", "canceling"] as const

/** One month of a price, whatever interval it was sold on. One-time prices are not recurring. */
const monthlyMinor = (price: {
  interval: "monthly" | "yearly" | "one_time"
  amountMinor: number
}): number | null => {
  if (price.interval === "monthly") return price.amountMinor
  if (price.interval === "yearly") return Math.round(price.amountMinor / 12)
  return null
}

export async function platformDashboard(
  db: DB,
  now: Date = new Date()
): Promise<Result<PlatformDashboard>> {
  const since30 = new Date(now.getTime() - 30 * DAY)
  const since7 = new Date(now.getTime() - 7 * DAY)
  const in30 = new Date(now.getTime() + 30 * DAY)

  const byPlan = await db
    .select({
      planCode: plans.code,
      planName: plans.name,
      n: sql<number>`count(*)::int`,
    })
    .from(subscriptions)
    .innerJoin(plans, eq(plans.id, subscriptions.planId))
    .where(inArray(subscriptions.status, ["active", "past_due", "canceling"]))
    .groupBy(plans.code, plans.name)
    .orderBy(desc(sql`count(*)`))

  const [trialRow] = await db
    .select({
      running: sql<number>`count(*) filter (where ${subscriptions.status} = 'trialing')::int`,
      ended: sql<number>`count(*) filter (where ${subscriptions.trialEndsAt} >= ${since30.toISOString()} and ${subscriptions.trialEndsAt} <= ${now.toISOString()})::int`,
      converted: sql<number>`count(*) filter (where ${subscriptions.trialEndsAt} >= ${since30.toISOString()} and ${subscriptions.trialEndsAt} <= ${now.toISOString()} and ${subscriptions.status} in ('active', 'past_due', 'canceling'))::int`,
    })
    .from(subscriptions)

  const [churnRow] = await db
    .select({
      ended: sql<number>`count(*) filter (where ${subscriptions.status} in ('canceled', 'expired') and coalesce(${subscriptions.canceledAt}, ${subscriptions.updatedAt}) >= ${since30.toISOString()})::int`,
      liveBefore: sql<number>`count(*) filter (where ${subscriptions.createdAt} < ${since30.toISOString()} and ${subscriptions.status} not in ('canceled', 'expired'))::int`,
    })
    .from(subscriptions)
  const ended = Number(churnRow?.ended ?? 0)
  const liveAtWindowStart = Number(churnRow?.liveBefore ?? 0) + ended

  const failed = await db
    .select({
      currency: payments.currency,
      n: sql<number>`count(*)::int`,
      amountMinor: sql<number>`coalesce(sum(${payments.amountMinor}), 0)::bigint::float8`,
    })
    .from(payments)
    .where(and(eq(payments.status, "failed"), gte(payments.createdAt, since7)))
    .groupBy(payments.currency)

  const [renewalRow] = await db
    .select({
      n: sql<number>`count(*)::int`,
      nextAt: sql<string | null>`min(${subscriptions.currentPeriodEnd})`,
    })
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.status, "active"),
        eq(subscriptions.cancelAtPeriodEnd, false),
        gte(subscriptions.currentPeriodEnd, now),
        lte(subscriptions.currentPeriodEnd, in30)
      )
    )

  // MRR: the price of each paying subscription's effective version, monthly or yearly over twelve.
  const paying = await db
    .select({
      planId: subscriptions.planId,
      planVersionId: subscriptions.planVersionId,
    })
    .from(subscriptions)
    .where(inArray(subscriptions.status, [...PAYING]))
  const published = await db
    .select({ id: planVersions.id, planId: planVersions.planId })
    .from(planVersions)
    .where(eq(planVersions.status, "published"))
  const prices = await db
    .select({
      planVersionId: planPrices.planVersionId,
      currency: planPrices.currency,
      interval: planPrices.interval,
      amountMinor: planPrices.amountMinor,
    })
    .from(planPrices)
    .where(eq(planPrices.isActive, true))
  const publishedByPlan = new Map(published.map((p) => [p.planId, p.id]))
  const pricesByVersion = new Map<string, typeof prices>()
  for (const p of prices) {
    const list = pricesByVersion.get(p.planVersionId) ?? []
    list.push(p)
    pricesByVersion.set(p.planVersionId, list)
  }
  const mrr = new Map<string, { amountMinor: number; subscriptions: number }>()
  for (const sub of paying) {
    const versionId = sub.planVersionId ?? publishedByPlan.get(sub.planId)
    if (!versionId) continue
    for (const price of pricesByVersion.get(versionId) ?? []) {
      const monthly = monthlyMinor(price)
      if (monthly === null) continue
      const row = mrr.get(price.currency) ?? {
        amountMinor: 0,
        subscriptions: 0,
      }
      row.amountMinor += monthly
      row.subscriptions += 1
      mrr.set(price.currency, row)
      break
    }
  }

  // A job is failing when its newest run failed. Small per-key reads, one per handler in the panel.
  const keys = await db.select({ key: scheduledJobs.key }).from(scheduledJobs)
  const failing: PlatformDashboard["jobs"]["failing"] = []
  for (const { key } of keys) {
    const [last] = await db
      .select({
        status: scheduledJobRuns.status,
        startedAt: scheduledJobRuns.startedAt,
        error: scheduledJobRuns.error,
      })
      .from(scheduledJobRuns)
      .where(eq(scheduledJobRuns.jobKey, key))
      .orderBy(desc(scheduledJobRuns.startedAt))
      .limit(1)
    if (last?.status === "failed")
      failing.push({
        key,
        lastRunAt: last.startedAt.toISOString(),
        error: last.error,
      })
  }

  const [backlog] = await db
    .select({
      n: sql<number>`count(*)::int`,
      oldest: sql<string | null>`min(${providerEvents.receivedAt})`,
    })
    .from(providerEvents)
    .where(isNull(providerEvents.processedAt))

  return ok({
    data: {
      generatedAt: now.toISOString(),
      activeSubscriptions: byPlan.map((p) => ({
        planCode: p.planCode,
        planName: p.planName,
        count: Number(p.n),
      })),
      trials: {
        running: Number(trialRow?.running ?? 0),
        endedLast30Days: Number(trialRow?.ended ?? 0),
        convertedLast30Days: Number(trialRow?.converted ?? 0),
      },
      churn: {
        endedLast30Days: ended,
        liveAtWindowStart,
        rate: liveAtWindowStart === 0 ? null : ended / liveAtWindowStart,
      },
      failedPayments: {
        last7Days: failed.reduce((n, f) => n + Number(f.n), 0),
        byCurrency: failed.map((f) => ({
          currency: f.currency,
          count: Number(f.n),
          amountMinor: Number(f.amountMinor),
        })),
      },
      renewals: {
        next30Days: Number(renewalRow?.n ?? 0),
        nextAt: renewalRow?.nextAt
          ? new Date(renewalRow.nextAt).toISOString()
          : null,
      },
      mrr: [...mrr.entries()]
        .map(([currency, v]) => ({ currency, ...v }))
        .sort((a, b) => a.currency.localeCompare(b.currency)),
      jobs: { failing },
      providerEvents: {
        unprocessed: Number(backlog?.n ?? 0),
        oldestReceivedAt: backlog?.oldest
          ? new Date(backlog.oldest).toISOString()
          : null,
      },
    },
  })
}
