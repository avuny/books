import { describe, expect, it } from "vitest"
import {
  CAMPAIGN_AUDIT_EVENTS,
  CAMPAIGN_CHANNELS,
  CAMPAIGN_STATUSES,
} from "./constants.js"
import { CampaignErrorCode } from "./errors.js"

describe("campaign constants (CT-ENUM)", () => {
  it("defines the campaign status lifecycle and channels", () => {
    expect(CAMPAIGN_STATUSES).toEqual([
      "DRAFT",
      "ACTIVE",
      "COMPLETED",
      "CANCELLED",
    ])
    expect(CAMPAIGN_CHANNELS).toEqual([
      "EMAIL",
      "SOCIAL_MEDIA",
      "EVENT",
      "ADVERTISING",
      "REFERRAL",
      "OTHER",
    ])
  })

  it("defines campaign error codes where keys equal values", () => {
    expect(Object.keys(CampaignErrorCode).length).toBe(10)
    for (const [key, value] of Object.entries(CampaignErrorCode)) {
      expect(key).toBe(value)
    }
    expect(CampaignErrorCode.CRM_CAMPAIGN_NOT_FOUND).toBe(
      "CRM_CAMPAIGN_NOT_FOUND"
    )
    expect(CampaignErrorCode.CRM_CAMPAIGN_NOT_ATTRIBUTABLE).toBe(
      "CRM_CAMPAIGN_NOT_ATTRIBUTABLE"
    )
    expect(CampaignErrorCode.CRM_INVALID_TRANSITION).toBe(
      "CRM_INVALID_TRANSITION"
    )
  })

  it("defines campaign audit events as <resource>.<event>", () => {
    expect(CAMPAIGN_AUDIT_EVENTS.CREATED).toBe("campaign.created")
    expect(CAMPAIGN_AUDIT_EVENTS.ACTIVATED).toBe("campaign.activated")
    expect(CAMPAIGN_AUDIT_EVENTS.COMPLETED).toBe("campaign.completed")
    expect(CAMPAIGN_AUDIT_EVENTS.CANCELLED).toBe("campaign.cancelled")
    expect(CAMPAIGN_AUDIT_EVENTS.RECIPIENT_ADDED).toBe(
      "campaign.recipient_added"
    )
    expect(CAMPAIGN_AUDIT_EVENTS.RECIPIENT_REMOVED).toBe(
      "campaign.recipient_removed"
    )
  })
})
