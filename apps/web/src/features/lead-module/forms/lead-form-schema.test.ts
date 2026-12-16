import { describe, expect, it } from "vitest"

import { leadTranslationsAr, leadTranslationsEn } from "@avuny/contracts/lead"

import {
  createLeadFormSchema,
  getCreateLeadDefaults,
  getUpdateLeadDefaults,
  toCreateLeadInput,
  toUpdateLeadInput,
  type LeadFormValidationStrings,
} from "./lead-form-schema"

/** The locale files are the source of the messages, never literals here. */
const EN: LeadFormValidationStrings = leadTranslationsEn.validation
const AR: LeadFormValidationStrings = leadTranslationsAr.validation

/**
 * Distinct sentinels: if any message surfaces that is not one of these, it
 * is a zod default (or a leftover literal) leaking through.
 */
const SENTINEL: LeadFormValidationStrings = {
  invalidId: "SENTINEL_INVALID_ID",
  contactNameRequired: "SENTINEL_CONTACT_NAME_REQUIRED",
  contactNameTooLong: "SENTINEL_CONTACT_NAME_TOO_LONG",
  companyNameTooLong: "SENTINEL_COMPANY_NAME_TOO_LONG",
  emailInvalid: "SENTINEL_EMAIL_INVALID",
  emailTooLong: "SENTINEL_EMAIL_TOO_LONG",
  phoneInvalid: "SENTINEL_PHONE_INVALID",
  phoneTooLong: "SENTINEL_PHONE_TOO_LONG",
}

const CreateLeadFormSchema = createLeadFormSchema(EN)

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

describe("lead validation messages (#1176)", () => {
  const base = {
    ownerId: OWNER,
    contactName: "Jane Smith",
    companyName: "",
    email: "",
    phone: "",
    source: "",
    campaignId: "",
  }
  const cases: [
    string,
    Record<string, string>,
    keyof LeadFormValidationStrings,
  ][] = [
    ["missing owner", { ownerId: "" }, "invalidId"],
    ["blank contact name", { contactName: "  " }, "contactNameRequired"],
    [
      "over-long contact name",
      { contactName: "x".repeat(151) },
      "contactNameTooLong",
    ],
    [
      "over-long company name",
      { companyName: "x".repeat(151) },
      "companyNameTooLong",
    ],
    ["invalid email", { email: "not-an-email" }, "emailInvalid"],
    ["over-long email", { email: "x".repeat(255) }, "emailTooLong"],
    ["invalid phone", { phone: "12" }, "phoneInvalid"],
    ["over-long phone", { phone: "1".repeat(33) }, "phoneTooLong"],
    ["non-uuid campaign id", { campaignId: "not-a-uuid" }, "invalidId"],
  ]

  it.each(cases)(
    "%s shows the sentinel, never a zod default",
    (_label, patch, key) => {
      const parsed = createLeadFormSchema(SENTINEL).safeParse({
        ...base,
        ...patch,
      })
      expect(parsed.success).toBe(false)
      if (!parsed.success) {
        expect(parsed.error.issues.map((issue) => issue.message)).toContain(
          SENTINEL[key]
        )
      }
    }
  )

  it.each(cases)("%s is translated in Arabic", (_label, patch, key) => {
    const parsed = createLeadFormSchema(AR).safeParse({ ...base, ...patch })
    expect(parsed.success).toBe(false)
    if (!parsed.success) {
      expect(parsed.error.issues.map((issue) => issue.message)).toContain(
        AR[key]
      )
      expect(AR[key]).not.toBe(EN[key])
    }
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
