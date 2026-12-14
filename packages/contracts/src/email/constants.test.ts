import { describe, expect, it } from "vitest"
import {
  EMAIL_AUDIT_EVENTS,
  EMAIL_CONSENT_SOURCES,
  EMAIL_CONSENT_STATUSES,
  EMAIL_DELIVERY_EVENT_TYPES,
  EMAIL_MERGE_FIELDS,
  EMAIL_RECIPIENT_SKIP_REASONS,
  EMAIL_RECIPIENT_STATUSES,
  EMAIL_SEND_STATUSES,
  EMAIL_SOURCE_MODULES,
  EMAIL_SUPPRESSION_REASONS,
  EMAIL_SUPPRESSION_SCOPES,
  EMAIL_SUPPRESSION_SOURCES,
} from "./constants.js"
import { EmailErrorCode } from "./errors.js"

describe("email constants (CT-ENUM)", () => {
  it("defines the send and recipient lifecycles (SPEC §3.1, §3.2)", () => {
    expect(EMAIL_SEND_STATUSES).toEqual([
      "QUEUED",
      "SENDING",
      "SENT",
      "FAILED",
      "CANCELLED",
    ])
    expect(EMAIL_RECIPIENT_STATUSES).toEqual([
      "QUEUED",
      "SENDING",
      "SENT",
      "DELIVERED",
      "SUPPRESSED",
      "SKIPPED",
      "FAILED",
      "BOUNCED",
      "COMPLAINED",
      "UNSUBSCRIBED",
    ])
    expect(EMAIL_RECIPIENT_SKIP_REASONS).toEqual([
      "NO_ADDRESS",
      "DUPLICATE",
      "BATCH_CANCELLED",
      "SUPPRESSED",
      "NO_CONSENT",
    ])
  })

  it("defines consent and suppression vocabulary (SPEC §5.3, §5.4)", () => {
    expect(EMAIL_CONSENT_STATUSES).toEqual(["GRANTED", "WITHDRAWN"])
    expect(EMAIL_CONSENT_SOURCES).toEqual([
      "LEAD_CAPTURE",
      "PARTY_RECORD",
      "MANUAL",
      "IMPORT",
      "UNSUBSCRIBE",
    ])
    expect(EMAIL_SUPPRESSION_REASONS).toEqual([
      "UNSUBSCRIBE",
      "HARD_BOUNCE",
      "SPAM_COMPLAINT",
      "MANUAL",
    ])
    expect(EMAIL_SUPPRESSION_SOURCES).toEqual([
      "UNSUBSCRIBE_LINK",
      "PROVIDER_WEBHOOK",
      "MANUAL",
      "IMPORT",
    ])
    expect(EMAIL_SUPPRESSION_SCOPES).toEqual(["ORGANIZATION", "PLATFORM"])
  })

  it("defines event types, source modules and merge fields", () => {
    expect(EMAIL_DELIVERY_EVENT_TYPES).toEqual([
      "DELIVERED",
      "BOUNCED",
      "COMPLAINED",
      "OPENED",
      "CLICKED",
      "UNSUBSCRIBED",
    ])
    expect(EMAIL_SOURCE_MODULES).toEqual(["crm_campaign"])
    expect(EMAIL_MERGE_FIELDS).toEqual([
      "first_name",
      "company",
      "unsubscribe_url",
    ])
  })

  it("defines exactly the SPEC §6.6 error codes, keys equal values", () => {
    expect(Object.values(EmailErrorCode).sort()).toEqual(
      [
        "CRM_MODULE_DISABLED",
        "EMAIL_CAMPAIGN_NOT_SENDABLE",
        "EMAIL_CONSENT_NOT_FOUND",
        "EMAIL_INVALID_ADDRESS",
        "EMAIL_INVALID_CONTENT",
        "EMAIL_NOT_CONFIGURED",
        "EMAIL_NO_RECIPIENTS",
        "EMAIL_SEND_QUOTA_EXCEEDED",
        "EMAIL_SUPPRESSION_GLOBAL",
        "EMAIL_SUPPRESSION_NOT_FOUND",
        "EMAIL_UNSUBSCRIBE_TOKEN_INVALID",
      ].sort()
    )
    for (const [key, value] of Object.entries(EmailErrorCode)) {
      expect(key).toBe(value)
    }
  })

  it("defines email audit events as <resource>.<event>", () => {
    expect(EMAIL_AUDIT_EVENTS.SEND_ACCEPTED).toBe("email.send_accepted")
    expect(EMAIL_AUDIT_EVENTS.SEND_CANCELLED).toBe("email.send_cancelled")
    expect(EMAIL_AUDIT_EVENTS.SUPPRESSION_CREATED).toBe(
      "email.suppression_created"
    )
    expect(EMAIL_AUDIT_EVENTS.CONSENT_WITHDRAWN).toBe(
      "email.consent_withdrawn"
    )
  })
})
