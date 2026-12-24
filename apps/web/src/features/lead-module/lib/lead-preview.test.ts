import { describe, expect, it } from "vitest"

import { buildConvertPreview } from "./lead-preview"

describe("buildConvertPreview", () => {
  it("uses the company name and ORGANIZATION type when a company is set", () => {
    expect(
      buildConvertPreview({
        companyName: "Acme Corp",
        contactName: "Jane Smith",
        email: "jane@acme.test",
        phone: "+1 234 567 8900",
      })
    ).toEqual({
      displayName: "Acme Corp",
      partyType: "ORGANIZATION",
      emails: [
        {
          id: "preview-email",
          email: "jane@acme.test",
          label: null,
          isPrimary: true,
        },
      ],
      phones: [
        {
          id: "preview-phone",
          phone: "+1 234 567 8900",
          label: null,
          isPrimary: true,
        },
      ],
    })
  })

  it("uses the contact name and PERSON type without a company", () => {
    expect(
      buildConvertPreview({
        companyName: null,
        contactName: "Jane Smith",
        email: null,
        phone: null,
      })
    ).toEqual({
      displayName: "Jane Smith",
      partyType: "PERSON",
      emails: [],
      phones: [],
    })
  })

  it("treats a blank company name as no company", () => {
    const preview = buildConvertPreview({
      companyName: "   ",
      contactName: "Jane Smith",
      email: "jane@acme.test",
      phone: null,
    })
    expect(preview.displayName).toBe("Jane Smith")
    expect(preview.partyType).toBe("PERSON")
  })

  it("never names an existing party", () => {
    const preview = buildConvertPreview({
      companyName: "Acme Corp",
      contactName: "Jane Smith",
      email: "jane@acme.test",
      phone: "+1 234 567 8900",
    })
    expect(preview).not.toHaveProperty("partyId")
    expect(preview).not.toHaveProperty("existingParty")
  })
})
