import { describe, expect, it } from "vitest"
import {
  CreateEmailSuppressionSchema,
  EmailAddressSchema,
  EmailSendDtoSchema,
  EmailSuppressionOffsetListQuerySchema,
  RecordEmailConsentSchema,
  SendCampaignEmailSchema,
  UpdateEmailOrgSettingsSchema,
} from "./schemas.js"

const orgId = "11111111-1111-4111-8111-111111111111"
const sendId = "22222222-2222-4222-8222-222222222222"
const campaignId = "33333333-3333-4333-8333-333333333333"

describe("email schemas", () => {
  it("address normalizes trim and case (SPEC §2.4) and rejects malformed", () => {
    expect(EmailAddressSchema.parse("  Person@Example.COM ")).toBe(
      "person@example.com"
    )
    expect(EmailAddressSchema.safeParse("not-an-address").success).toBe(false)
    expect(EmailAddressSchema.safeParse("a@b").success).toBe(false)
  })

  it("send requires subject and body text, nothing else (D-EMAIL-9)", () => {
    const parsed = SendCampaignEmailSchema.parse({
      subject: "Spring launch",
      bodyText: "Hello {{first_name}}",
    })
    expect(parsed.bodyHtml).toBeUndefined()
    expect(parsed.testSendTo).toBeUndefined()
    expect(
      SendCampaignEmailSchema.safeParse({ bodyText: "Hello" }).success
    ).toBe(false)
    expect(
      SendCampaignEmailSchema.safeParse({ subject: "Hi" }).success
    ).toBe(false)
    expect(
      SendCampaignEmailSchema.safeParse({ subject: "  ", bodyText: "Hello" })
        .success
    ).toBe(false)
  })

  it("send accepts optional HTML and a normalized test address", () => {
    const parsed = SendCampaignEmailSchema.parse({
      subject: "Spring launch",
      bodyText: "Hello",
      bodyHtml: "<p>Hello</p>",
      testSendTo: "Me@Example.com",
    })
    expect(parsed.testSendTo).toBe("me@example.com")
    expect(
      SendCampaignEmailSchema.safeParse({
        subject: "Hi",
        bodyText: "Hello",
        testSendTo: "nope",
      }).success
    ).toBe(false)
  })

  it("manual suppression is address-only; scope/reason are server-set", () => {
    expect(
      CreateEmailSuppressionSchema.parse({ address: "A@Example.com" })
    ).toEqual({ address: "a@example.com" })
    expect(CreateEmailSuppressionSchema.safeParse({}).success).toBe(false)
  })

  it("consent record requires status and source (D-EMAIL-5)", () => {
    const parsed = RecordEmailConsentSchema.parse({
      address: "a@example.com",
      status: "GRANTED",
      source: "LEAD_CAPTURE",
    })
    expect(parsed.evidence).toBeUndefined()
    expect(
      RecordEmailConsentSchema.safeParse({
        address: "a@example.com",
        status: "MAYBE",
        source: "LEAD_CAPTURE",
      }).success
    ).toBe(false)
    expect(
      RecordEmailConsentSchema.safeParse({
        address: "a@example.com",
        status: "GRANTED",
      }).success
    ).toBe(false)
  })

  it("settings update needs at least one field; null clears to default", () => {
    expect(UpdateEmailOrgSettingsSchema.safeParse({}).success).toBe(false)
    expect(
      UpdateEmailOrgSettingsSchema.parse({ replyTo: null })
    ).toEqual({ replyTo: null })
    expect(
      UpdateEmailOrgSettingsSchema.parse({ fromName: "Acme" }).fromName
    ).toBe("Acme")
    expect(
      UpdateEmailOrgSettingsSchema.safeParse({ replyTo: "nope" }).success
    ).toBe(false)
  })

  it("list query defaults page/pageSize and caps pageSize", () => {
    const parsed = EmailSuppressionOffsetListQuerySchema.parse({})
    expect(parsed.page).toBe(1)
    expect(parsed.pageSize).toBe(20)
    expect(
      EmailSuppressionOffsetListQuerySchema.safeParse({ pageSize: 101 })
        .success
    ).toBe(false)
    expect(
      EmailSuppressionOffsetListQuerySchema.parse({ search: "  " }).search
    ).toBeUndefined()
  })

  it("send DTO parses a full snapshot and rejects a bad status", () => {
    const dto = {
      id: sendId,
      orgId,
      sourceModule: "crm_campaign",
      sourceId: campaignId,
      subject: "Spring launch",
      bodyText: "Hello",
      bodyHtml: null,
      fromName: "Acme",
      replyTo: null,
      status: "QUEUED",
      recipientCount: 3,
      deliverableCount: 2,
      counts: {
        queued: 2,
        sent: 0,
        delivered: 0,
        bounced: 0,
        complained: 0,
        unsubscribed: 0,
        suppressed: 1,
        skipped: 0,
        failed: 0,
      },
      createdBy: null,
      queuedAt: "2026-12-07T10:00:00.000Z",
      sentAt: null,
      cancelledAt: null,
      createdAt: "2026-12-07T10:00:00.000Z",
      updatedAt: "2026-12-07T10:00:00.000Z",
    }
    expect(EmailSendDtoSchema.parse(dto).status).toBe("QUEUED")
    expect(
      EmailSendDtoSchema.safeParse({ ...dto, status: "DRAFT" }).success
    ).toBe(false)
  })
})
