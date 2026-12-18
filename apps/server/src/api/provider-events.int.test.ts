import { beforeAll, describe, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import { ingestProviderEvent, type ProviderEvent } from "@avuny/entitlements"
import { plans, providerEvents, subscriptions } from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
} from "./test-support/index.js"

const day = (n: number) => new Date(Date.UTC(2026, 10, n))

/** AC8: duplicated, replayed and reordered provider events never double-apply or move state back. */
describe("provider event ledger (real database)", () => {
  let db: typeof import("./db.js").db
  let subId: string
  const tag = `pe${Date.now()}`
  const ref = `sub_${tag}`

  beforeAll(async () => {
    const app = await createTestApp()
    db = (await import("./db.js")).db
    const orgId = (await createUserWithOrganization(app.app)).org.id
    const [p] = await db
      .insert(plans)
      .values({
        code: `pe_${tag}`,
        name: "PE",
        tier: 1,
        isPublic: false,
        isPurchasable: false,
      })
      .returning()
    // The creation path now subscribes every new organisation on the shipped default (#1736), so
    // this test replaces that subscription rather than adding a second live one: one live
    // subscription per organisation is a database invariant (subscriptions_org_live_uidx).
    await db.delete(subscriptions).where(eq(subscriptions.orgId, orgId))
    const [s] = await db
      .insert(subscriptions)
      .values({
        orgId,
        planId: p!.id,
        status: "created",
        provider: "testpay",
        providerSubscriptionRef: ref,
      })
      .returning()
    subId = s!.id
  })

  const paid = (id: string, at: Date, end: Date): ProviderEvent => ({
    type: "payment_succeeded",
    eventId: `${tag}_${id}`,
    providerSubscriptionRef: ref,
    occurredAt: at,
    periodStart: at,
    periodEnd: end,
  })
  const failed = (id: string, at: Date): ProviderEvent => ({
    type: "payment_failed",
    eventId: `${tag}_${id}`,
    providerSubscriptionRef: ref,
    occurredAt: at,
  })
  const sub = async () =>
    (
      await db.select().from(subscriptions).where(eq(subscriptions.id, subId))
    )[0]!

  it("applies once, skips a duplicate, and ignores an older event", async () => {
    const first = await ingestProviderEvent(
      db,
      "testpay",
      paid("a", day(5), day(35))
    )
    expect(first).toEqual({ duplicate: false, outcome: "applied" })
    expect((await sub()).status).toBe("active")

    const again = await ingestProviderEvent(
      db,
      "testpay",
      paid("a", day(5), day(35))
    )
    expect(again).toEqual({ duplicate: true })

    // A failure that happened BEFORE the payment arrives late: stale, state stays active.
    const late = await ingestProviderEvent(db, "testpay", failed("b", day(3)))
    expect(late).toEqual({ duplicate: false, outcome: "stale" })
    expect((await sub()).status).toBe("active")

    const newer = await ingestProviderEvent(db, "testpay", failed("c", day(40)))
    expect(newer).toEqual({ duplicate: false, outcome: "applied" })
    expect((await sub()).status).toBe("past_due")
  })

  it("records unmatched events and keeps every row in the ledger", async () => {
    const stray: ProviderEvent = {
      ...failed("z", day(6)),
      providerSubscriptionRef: `nope_${tag}`,
    }
    expect(await ingestProviderEvent(db, "testpay", stray)).toEqual({
      duplicate: false,
      outcome: "unmatched",
    })
    const rows = await db
      .select()
      .from(providerEvents)
      .where(eq(providerEvents.provider, "testpay"))
    const mine = rows.filter((r) => r.eventId.startsWith(tag))
    expect(
      mine.map((r) => `${r.eventId.slice(tag.length + 1)}:${r.outcome}`).sort()
    ).toEqual(["a:applied", "b:stale", "c:applied", "z:unmatched"])
    expect(mine.every((r) => r.processedAt)).toBe(true)
  })
})
