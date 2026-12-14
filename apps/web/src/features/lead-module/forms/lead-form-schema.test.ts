import { describe, expect, it } from "vitest"

import {
  CreateLeadFormSchema,
  getCreateLeadDefaults,
  getUpdateLeadDefaults,
  toCreateLeadInput,
  toUpdateLeadInput,
} from "./lead-form-schema"

const OWNER = "11111111-1111-4111-8111-111111111111"

describe("CreateLeadFormSchema", () => {
  it("accepts a full lead and keeps every value", () => {
    const parsed = CreateLeadFormSchema.safeParse({
      ownerId: OWNER,
      contactName: "Jane Smith",
      companyName: "Acme Corp",
      email: "jane@acme.test",
      phone: "+1 234 567 8900",
      source: "WEBSITE",
    })
    expect(parsed.success).toBe(true)
    if (parsed.success) {
      expect(parsed.data).toEqual({
        ownerId: OWNER,
        contactName: "Jane Smith",
        companyName: "Acme Corp",
        email: "jane@acme.test",
        phone: "+1 234 567 8900",
        source: "WEBSITE",
      })
    }
  })

  it("turns blank optional fields into null (company/email/phone) and undefined (source)", () => {
    const parsed = CreateLeadFormSchema.safeParse({
      ownerId: OWNER,
      contactName: "Jane Smith",
      companyName: "",
      email: "   ",
      phone: "",
      source: "",
    })
    expect(parsed.success).toBe(true)
    if (parsed.success) {
      expect(parsed.data.companyName).toBeNull()
      expect(parsed.data.email).toBeNull()
      expect(parsed.data.phone).toBeNull()
      expect(parsed.data.source).toBeUndefined()
      expect(toCreateLeadInput(parsed.data).contactName).toBe("Jane Smith")
    }
  })

  it("rejects a missing owner and a blank contact name", () => {
    expect(
      CreateLeadFormSchema.safeParse({
        ownerId: "",
        contactName: "",
        companyName: "",
        email: "",
        phone: "",
        source: "",
      }).success
    ).toBe(false)
  })

  it("rejects an invalid email and a phone with too few digits", () => {
    expect(
      CreateLeadFormSchema.safeParse({
        ownerId: OWNER,
        contactName: "Jane Smith",
        companyName: "",
        email: "not-an-email",
        phone: "",
        source: "",
      }).success
    ).toBe(false)
    expect(
      CreateLeadFormSchema.safeParse({
        ownerId: OWNER,
        contactName: "Jane Smith",
        companyName: "",
        email: "",
        phone: "12",
        source: "",
      }).success
    ).toBe(false)
  })

  it("accepts an optional campaign id for first-touch attribution", () => {
    const campaignId = "22222222-2222-4222-8222-222222222222"
    const parsed = CreateLeadFormSchema.safeParse({
      ownerId: OWNER,
      contactName: "Jane Smith",
      companyName: "",
      email: "",
      phone: "",
      source: "",
      campaignId,
    })
    expect(parsed.success).toBe(true)
    if (parsed.success) {
      expect(parsed.data.campaignId).toBe(campaignId)
      expect(toCreateLeadInput(parsed.data).campaignId).toBe(campaignId)
    }
  })

  it("turns a blank campaign id into undefined", () => {
    const parsed = CreateLeadFormSchema.safeParse({
      ownerId: OWNER,
      contactName: "Jane Smith",
      companyName: "",
      email: "",
      phone: "",
      source: "",
      campaignId: "",
    })
    expect(parsed.success).toBe(true)
    if (parsed.success) {
      expect(parsed.data.campaignId).toBeUndefined()
    }
  })

  it("rejects a non-uuid campaign id", () => {
    expect(
      CreateLeadFormSchema.safeParse({
        ownerId: OWNER,
        contactName: "Jane Smith",
        companyName: "",
        email: "",
        phone: "",
        source: "",
        campaignId: "not-a-uuid",
      }).success
    ).toBe(false)
  })

  it("rejects an unknown source", () => {
    expect(
      CreateLeadFormSchema.safeParse({
        ownerId: OWNER,
        contactName: "Jane Smith",
        companyName: "",
        email: "",
        phone: "",
        source: "SMOKE_SIGNAL",
      }).success
    ).toBe(false)
  })
})

describe("lead form defaults", () => {
  it("defaults the owner to the signed-in user when known", () => {
    expect(getCreateLeadDefaults(OWNER).ownerId).toBe(OWNER)
    expect(getCreateLeadDefaults(null).ownerId).toBe("")
  })

  it("prefills the update form from the lead", () => {
    const defaults = getUpdateLeadDefaults({
      id: "lead-1",
      orgId: "org-1",
      ownerId: OWNER,
      companyName: "Acme Corp",
      contactName: "Jane Smith",
      email: null,
      phone: "+1 234 567 8900",
      source: "REFERRAL",
      status: "NEW",
      disqualifiedReason: null,
      convertedPartyId: null,
      campaignId: null,
      createdAt: "2026-11-29T00:00:00.000Z",
      updatedAt: "2026-11-29T00:00:00.000Z",
      deletedAt: null,
    })
    expect(defaults).toEqual({
      ownerId: OWNER,
      contactName: "Jane Smith",
      companyName: "Acme Corp",
      email: "",
      phone: "+1 234 567 8900",
      source: "REFERRAL",
      campaignId: "",
    })
  })

  it("never sends campaign_id on update (first-touch attribution)", () => {
    const parsed = CreateLeadFormSchema.safeParse({
      ownerId: OWNER,
      contactName: "Jane Smith",
      companyName: "",
      email: "",
      phone: "",
      source: "",
      campaignId: "22222222-2222-4222-8222-222222222222",
    })
    expect(parsed.success).toBe(true)
    if (parsed.success) {
      expect(toUpdateLeadInput(parsed.data)).not.toHaveProperty("campaignId")
    }
  })
})
