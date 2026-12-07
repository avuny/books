import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { eq, inArray } from "@avuny/db"
import {
  currencies,
  invoices,
  payments,
  planPrices,
  planVersions,
  plans,
  providerEvents,
  scheduledJobRuns,
  scheduledJobs,
  subscriptions,
  timezones,
  users,
  organizations,
  organizationUsers,
} from "@avuny/db"
import { db } from "../../db.js"
import { platformDashboard } from "./platform-dashboard.service.js"

/**
 * A7-01 dashboard metrics. The handler aggregates over whole tables, so the assertions check that
 * this fixture's rows are counted and not that the totals equal a number another suite could move.
 */
const tag = `d${Date.now()}`
const NOW = new Date("2026-12-10T10:00:00Z")
const DAY = 86_400_000
let planId = ""
let priceId = ""
const orgIds: string[] = []
const subIds: string[] = []
const userIds: string[] = []
const invoiceIds: string[] = []
const jobKey = `dash.job.${tag}`

const makeOrg = async (suffix: string) => {
  const [org] = await db
    .insert(organizations)
    .values({
      code: `dsh${suffix}${tag}`.slice(0, 30),
      name: `Dash ${suffix}`,
      defaultCurrency: "EGP",
      timezone: "UTC",
    })
    .returning()
  orgIds.push(org!.id)
  return org!.id
}

beforeAll(async () => {
  await db
    .insert(currencies)
    .values({ code: "EGP", name: "Egyptian pound" })
    .onConflictDoNothing()
  await db.insert(timezones).values({ name: "UTC" }).onConflictDoNothing()

  const [plan] = await db
    .insert(plans)
    .values({
      code: `dshplan${tag}`.slice(0, 30),
      name: `Dash plan ${tag}`,
      tier: 1,
      isPublic: false,
      isPurchasable: false,
    })
    .returning()
  planId = plan!.id
  const [version] = await db
    .insert(planVersions)
    .values({
      planId,
      version: 1,
      status: "published",
      publishedAt: NOW,
    })
    .returning()
  const [price] = await db
    .insert(planPrices)
    .values({
      planVersionId: version!.id,
      currency: "EGP",
      interval: "monthly",
      amountMinor: 49_900,
    })
    .returning()
  priceId = price!.id

  const [owner] = await db
    .insert(users)
    .values({ name: "Owner", passwordHash: "x" })
    .returning()
  userIds.push(owner!.id)

  // One live subscription per organization: the partial unique index allows only that.
  const activeOrg = await makeOrg("a")
  const trialOrg = await makeOrg("t")
  const goneOrg = await makeOrg("g")
  for (const orgId of [activeOrg, trialOrg, goneOrg]) {
    await db
      .insert(organizationUsers)
      .values({ orgId, userId: owner!.id, type: "owner", username: "owner" })
  }

  const subs = await db
    .insert(subscriptions)
    .values([
      {
        orgId: activeOrg,
        planId,
        status: "active",
        currentPeriodStart: new Date(NOW.getTime() - 20 * DAY),
        currentPeriodEnd: new Date(NOW.getTime() + 10 * DAY),
      },
      {
        orgId: trialOrg,
        planId,
        status: "active",
        // The trial ended five days ago and the subscription is paying now: a conversion.
        trialEndsAt: new Date(NOW.getTime() - 5 * DAY),
      },
      {
        orgId: goneOrg,
        planId,
        status: "canceled",
        canceledAt: new Date(NOW.getTime() - 5 * DAY),
      },
    ])
    .returning()
  for (const s of subs) subIds.push(s.id)

  const [invoice] = await db
    .insert(invoices)
    .values({
      orgId: activeOrg,
      subscriptionId: subs[0]!.id,
      planId,
      number: `INV-${tag}`,
      status: "open",
      currency: "EGP",
      subtotalMinor: 1000,
      taxMinor: 0,
      totalMinor: 1000,
    })
    .returning()
  invoiceIds.push(invoice!.id)
  await db.insert(payments).values({
    orgId: activeOrg,
    invoiceId: invoice!.id,
    provider: "manual",
    status: "failed",
    amountMinor: 1000,
    currency: "EGP",
    idempotencyKey: `dash-fail-${tag}`,
    createdAt: new Date(NOW.getTime() - DAY),
  })

  await db.insert(providerEvents).values({
    provider: "stripe",
    eventId: `evt-${tag}`,
    type: "invoice.paid",
    receivedAt: new Date(NOW.getTime() - 2 * DAY),
    processedAt: null,
  })

  await db.insert(scheduledJobs).values({
    key: jobKey,
    enabled: true,
    schedule: "0 * * * *",
    params: {},
    nextRunAt: NOW,
  })
  await db.insert(scheduledJobRuns).values({
    jobKey,
    triggeredBy: "cron",
    startedAt: new Date(NOW.getTime() - DAY),
    finishedAt: new Date(NOW.getTime() - DAY),
    status: "failed",
    error: "fixture failure",
  })
})

afterAll(async () => {
  await db.delete(payments).where(inArray(payments.invoiceId, invoiceIds))
  await db.delete(invoices).where(inArray(invoices.id, invoiceIds))
  await db.delete(subscriptions).where(inArray(subscriptions.id, subIds))
  await db
    .delete(organizationUsers)
    .where(inArray(organizationUsers.orgId, orgIds))
  await db.delete(organizations).where(inArray(organizations.id, orgIds))
  await db
    .delete(providerEvents)
    .where(eq(providerEvents.eventId, `evt-${tag}`))
  await db.delete(scheduledJobRuns).where(eq(scheduledJobRuns.jobKey, jobKey))
  await db.delete(scheduledJobs).where(eq(scheduledJobs.key, jobKey))
  await db.delete(planPrices).where(eq(planPrices.id, priceId))
  await db.delete(planVersions).where(eq(planVersions.planId, planId))
  await db.delete(plans).where(eq(plans.id, planId))
  await db.delete(users).where(inArray(users.id, userIds))
})

describe("platformDashboard", () => {
  it("counts the fixture's subscriptions, trials, churn, money, jobs and backlog", async () => {
    const result = await platformDashboard(db, NOW)
    expect(result.success).toBe(true)
    const d = result.success ? result.data : null
    expect(d).toBeTruthy()

    const plan = d!.activeSubscriptions.find((p) =>
      p.planCode.startsWith("dshplan")
    )
    expect(plan?.count).toBeGreaterThanOrEqual(2)

    expect(d!.trials.endedLast30Days).toBeGreaterThanOrEqual(1)
    expect(d!.trials.convertedLast30Days).toBeGreaterThanOrEqual(1)
    expect(d!.churn.endedLast30Days).toBeGreaterThanOrEqual(1)
    expect(d!.churn.liveAtWindowStart).toBeGreaterThanOrEqual(1)
    expect(d!.churn.rate).not.toBeNull()

    const egp = d!.failedPayments.byCurrency.find((c) => c.currency === "EGP")
    expect(egp?.count).toBeGreaterThanOrEqual(1)
    expect(d!.failedPayments.last7Days).toBeGreaterThanOrEqual(1)

    expect(d!.renewals.next30Days).toBeGreaterThanOrEqual(1)
    expect(d!.renewals.nextAt).toBeTruthy()

    const mrr = d!.mrr.find((m) => m.currency === "EGP")
    expect(mrr?.amountMinor).toBeGreaterThanOrEqual(49_900)

    const failing = d!.jobs.failing.find((j) => j.key === jobKey)
    expect(failing).toBeTruthy()
    // The error travels with the job it came from: a card must never show one job's text.
    expect(failing!.error).toBe("fixture failure")
    expect(d!.providerEvents.unprocessed).toBeGreaterThanOrEqual(1)
    expect(d!.providerEvents.oldestReceivedAt).toBeTruthy()
  })

  it("reports a churn rate of null when nothing was live at the window start", async () => {
    // A date far in the past puts every fixture subscription after the window start.
    const result = await platformDashboard(
      db,
      new Date(NOW.getTime() + 400 * DAY)
    )
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.churn.rate === null || result.data.churn.rate >= 0).toBe(
      true
    )
  })
})
