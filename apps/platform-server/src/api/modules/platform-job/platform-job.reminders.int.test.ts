import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { eq } from "@avuny/db"
import {
  currencies,
  organizationUsers,
  organizations,
  plans,
  subscriptions,
  timezones,
  userIdentifiers,
  users,
} from "@avuny/db"
import { db } from "../../db.js"
import type {
  NotificationSender,
  OutgoingMessage,
} from "../platform-notification/platform-notification.sender.js"
import {
  dunningSelect,
  renewalSelect,
  sendDunningMessages,
  sendRenewalReminders,
  sendTrialEndingReminders,
  trialEndingSelect,
} from "./platform-job.reminders.js"

/** PAC10 for reminder jobs: right day, verified owner email only, once per period. */
const tag = `r${Date.now()}`
const NOW = new Date("2026-12-10T10:00:00Z")
const DAY = 86_400_000
const sent: OutgoingMessage[] = []
const sender: NotificationSender = {
  send: async (m) => {
    sent.push(m)
  },
}
const P = { daysBefore: [3], link: "https://billing.example" }
let orgId = ""
let userId = ""
let planId = ""
let subId = ""

beforeAll(async () => {
  await db
    .insert(currencies)
    .values({ code: "EGP", name: "Egyptian pound" })
    .onConflictDoNothing()
  await db.insert(timezones).values({ name: "UTC" }).onConflictDoNothing()
  const [u] = await db
    .insert(users)
    .values({ name: "Owner", passwordHash: "x" })
    .returning()
  userId = u!.id
  await db.insert(userIdentifiers).values({
    userId,
    type: "email",
    value: `${tag}@rem.example`,
    isPrimary: true,
    verifiedAt: new Date(),
  })
  const [org] = await db
    .insert(organizations)
    .values({
      code: `rem${tag}`,
      name: `Rem ${tag}`,
      defaultCurrency: "EGP",
      timezone: "UTC",
    })
    .returning()
  orgId = org!.id
  await db
    .insert(organizationUsers)
    .values({ orgId, userId, type: "owner", username: "owner" })
  const [plan] = await db
    .insert(plans)
    .values({
      code: `remplan${tag}`,
      name: `Plan ${tag}`,
      tier: 1,
      isPublic: false,
      isPurchasable: false,
    })
    .returning()
  planId = plan!.id
  const [sub] = await db
    .insert(subscriptions)
    .values({
      orgId,
      planId,
      status: "trialing",
      trialEndsAt: new Date(NOW.getTime() + 2.5 * DAY),
    })
    .returning()
  subId = sub!.id
})

afterAll(async () => {
  await db.delete(subscriptions).where(eq(subscriptions.orgId, orgId))
  await db.delete(organizationUsers).where(eq(organizationUsers.orgId, orgId))
  await db.delete(organizations).where(eq(organizations.id, orgId))
  await db.delete(userIdentifiers).where(eq(userIdentifiers.userId, userId))
  await db.delete(users).where(eq(users.id, userId))
  await db.delete(plans).where(eq(plans.id, planId))
})

const mine = () => sent.filter((m) => m.to === `${tag}@rem.example`)

describe("reminder jobs", () => {
  it("sends the trial reminder on the configured day, once", async () => {
    // 2.5 days left rounds up to 3, which is in daysBefore.
    await sendTrialEndingReminders(db, sender, NOW, P)
    await sendTrialEndingReminders(db, sender, NOW, P)
    expect(mine()).toHaveLength(1)
    expect(mine()[0]!.subject).toContain("3")
    expect(mine()[0]!.body).toContain("https://billing.example")
    // #1060 value-shape through the real join: org and plan names are distinct
    // seeded values and each lands in its own template variable. (The mapped
    // Drizzle path maps by position, so this alone would pass on the old
    // select too; the generated-SQL assertion below is the regression test.)
    expect(mine()[0]!.body).toContain(`Rem ${tag}`)
    expect(mine()[0]!.body).toContain(`Plan ${tag}`)
  })

  it("stays quiet on other days", async () => {
    const before = mine().length
    await sendTrialEndingReminders(db, sender, new Date(NOW.getTime() + DAY), P)
    expect(mine()).toHaveLength(before)
  })

  it("sends the renewal reminder for active subscriptions that renew", async () => {
    await db
      .update(subscriptions)
      .set({
        status: "active",
        trialEndsAt: null,
        currentPeriodStart: new Date(NOW.getTime() - 27 * DAY),
        currentPeriodEnd: new Date(NOW.getTime() + 2.5 * DAY),
      })
      .where(eq(subscriptions.id, subId))
    const before = mine().length
    await sendRenewalReminders(db, sender, NOW, P)
    await sendRenewalReminders(db, sender, NOW, P)
    expect(mine()).toHaveLength(before + 1)
    await db
      .update(subscriptions)
      .set({ cancelAtPeriodEnd: true })
      .where(eq(subscriptions.id, subId))
    await sendRenewalReminders(db, sender, new Date(NOW.getTime() + 1000), {
      ...P,
      daysBefore: [3, 2],
    })
    expect(mine()).toHaveLength(before + 1)
  })

  it("dunning: sends the step reached once, stops after grace, and stops when recovered", async () => {
    const failedAt = new Date(NOW.getTime() - 3.5 * DAY)
    await db
      .update(subscriptions)
      .set({
        status: "past_due",
        cancelAtPeriodEnd: false,
        pastDueSince: failedAt,
      })
      .where(eq(subscriptions.id, subId))
    const D = { steps: [0, 3, 6], link: "https://billing.example" }
    const before = mine().length
    await sendDunningMessages(db, sender, NOW, D)
    await sendDunningMessages(db, sender, NOW, D)
    expect(mine()).toHaveLength(before + 1)
    expect(mine()[before]!.body).toContain("4 days")

    // Past the grace period (7 days by default): nothing more is sent.
    await sendDunningMessages(db, sender, new Date(NOW.getTime() + 10 * DAY), D)
    expect(mine()).toHaveLength(before + 1)

    await db
      .update(subscriptions)
      .set({ status: "active", pastDueSince: null })
      .where(eq(subscriptions.id, subId))
    await sendDunningMessages(db, sender, new Date(NOW.getTime() + 3 * DAY), D)
    expect(mine()).toHaveLength(before + 1)
  })

  it("the generated SQL carries an explicit alias for every joined column", () => {
    // #1060: built from the reminders module's own select objects (not copies),
    // so removing an alias there fails this. toSQL() renders without executing.
    for (const select of [trialEndingSelect, renewalSelect, dunningSelect]) {
      const sqlText = db.select(select).from(subscriptions).toSQL().sql
      for (const alias of ["org_name", "plan_name"]) {
        expect(sqlText).toContain(`as "${alias}"`)
      }
    }
  })
})
