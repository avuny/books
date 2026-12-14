import { beforeAll, describe, expect, it } from "vitest"
import { emailDeliveryEvents, emailSendRecipients, emailSends } from "@avuny/db"
import { createTestApp, createUserWithOrganization, type TestApp } from "./test-support/index.js"

/**
 * #997 follow-up: an email_delivery_event may only name a send recipient of its own organization.
 *
 * The column used to carry a single-column foreign key to email_send_recipients.id, so a row could
 * hold one organization's org_id next to another organization's recipient and the only guard was a
 * nullity check on the pair. The composite key (org_id, send_recipient_id) ->
 * email_send_recipients(org_id, id) closes that: the database refuses the mismatched pair.
 *
 * The rows are inserted directly because no route writes these tables; the constraint is the thing
 * under test, not a service.
 */
describe("email delivery event tenant isolation", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("./db.js").db

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("./db.js")).db
  })

  async function seedOrg(label: string) {
    const { org } = await createUserWithOrganization(t.app)
    const [send] = await db
      .insert(emailSends)
      .values({
        orgId: org.id,
        sourceModule: "crm_campaign",
        sourceId: crypto.randomUUID(),
        subject: `Subject ${label}`,
        bodyText: "Body",
        fromName: "Test",
        recipientCount: 1,
        deliverableCount: 1,
      })
      .returning()
    const [recipient] = await db
      .insert(emailSendRecipients)
      .values({ orgId: org.id, sendId: send!.id, address: `a-${label}@example.com` })
      .returning()
    return { org, send: send!, recipient: recipient! }
  }

  function event(orgId: string | null, sendRecipientId: string | null) {
    return {
      orgId,
      sendRecipientId,
      provider: "resend",
      providerEventId: `evt-${crypto.randomUUID()}`,
      type: "DELIVERED" as const,
      occurredAt: new Date(),
      payload: { ok: true },
    }
  }

  it("refuses a recipient that belongs to another organization", async () => {
    const a = await seedOrg("a")
    const b = await seedOrg("b")
    // b's recipient under a's org: the pair is not in email_send_recipients(org_id, id).
    await expect(
      db.insert(emailDeliveryEvents).values(event(a.org.id, b.recipient.id))
    ).rejects.toThrow(/violates foreign key constraint|email_delivery_events_org_recipient_fk/)
  })

  it("writes the pair when the recipient belongs to the same organization", async () => {
    const a = await seedOrg("c")
    const [row] = await db
      .insert(emailDeliveryEvents)
      .values(event(a.org.id, a.recipient.id))
      .returning()
    expect(row?.orgId).toBe(a.org.id)
    expect(row?.sendRecipientId).toBe(a.recipient.id)
  })

  it("still accepts an unmapped event with neither organization nor recipient", async () => {
    const [row] = await db.insert(emailDeliveryEvents).values(event(null, null)).returning()
    expect(row?.orgId).toBeNull()
    expect(row?.sendRecipientId).toBeNull()
  })
})
