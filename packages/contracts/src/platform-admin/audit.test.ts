import { describe, expect, it } from "vitest"
import {
  auditReferenceFieldsFor,
  isDeclaredSecretReference,
  maskAuditPayload,
} from "./audit.js"

/**
 * The audit read path (#2236). The write path masks on the way in and keeps a declared reference
 * field; the read path has to ask the same question for the same resource, or the table holds
 * `PAYMOB_TEST` open while the API and the CSV show `***`.
 *
 * Both directions are asserted here: the reference is shown, and a real secret is still masked —
 * including when it sits under a credential-named key whose value happens to look like a reference.
 */
const provider = (value: Record<string, unknown>) =>
  maskAuditPayload(value, auditReferenceFieldsFor("payment-provider")) as Record<
    string,
    unknown
  >

describe("maskAuditPayload", () => {
  it("shows a declared reference field for the resource that declares it", () => {
    const masked = provider({
      code: "paymob",
      environment: "test",
      secretRef: "PAYMOB_TEST",
      refStatus: "missing",
      isEnabled: false,
    })
    expect(masked).toEqual({
      code: "paymob",
      environment: "test",
      secretRef: "PAYMOB_TEST",
      refStatus: "missing",
      isEnabled: false,
    })
  })

  it("still masks a credential-shaped value under the declared field", () => {
    const providerKey = ["sk", "live", "abcdefghijklmnopqrstuvwx"].join("_")
    expect(provider({ secretRef: providerKey }).secretRef).toBe("***")
    expect(provider({ secretRef: "-----BEGIN PRIVATE KEY-----" }).secretRef).toBe(
      "***"
    )
  })

  it("masks a credential-named key whose value merely looks like a reference", () => {
    // The disclosure guard: the exemption is by declared path, never by value shape, so a real
    // secret under `webhookSecret` is not shown just because it reads like an env-var name.
    const masked = provider({
      secretRef: "PAYMOB_TEST",
      webhookSecret: "PAYMOB_TEST",
      apiKey: "PAYMOB_TEST",
      config: { hmacSecret: "PAYMOB_TEST" },
    })
    expect(masked).toEqual({
      secretRef: "PAYMOB_TEST",
      webhookSecret: "***",
      apiKey: "***",
      config: { hmacSecret: "***" },
    })
  })

  it("gives no exemption to a resource that declares no reference fields", () => {
    expect(auditReferenceFieldsFor("platform-admin")).toEqual([])
    const masked = maskAuditPayload(
      { secretRef: "PAYMOB_TEST" },
      auditReferenceFieldsFor("platform-admin")
    ) as Record<string, unknown>
    expect(masked.secretRef).toBe("***")
  })

  it("does not exempt the field name at a deeper path", () => {
    // The declaration is a snapshot path, the same one the write site names: `secretRef` at the
    // root. A nested `config.secretRef` is gateway config and stays masked like any other key.
    const masked = provider({ config: { secretRef: "PAYMOB_TEST" } })
    expect(masked).toEqual({ config: { secretRef: "***" } })
  })

  it("leaves ordinary snapshot values alone", () => {
    const masked = provider({
      reason: "rotated the key",
      integrationIds: [123456],
      isEnabled: false,
      nested: { list: [{ id: 2, label: "ok" }] },
    })
    expect(masked).toEqual({
      reason: "rotated the key",
      integrationIds: [123456],
      isEnabled: false,
      nested: { list: [{ id: 2, label: "ok" }] },
    })
  })

  it("masks a UUID and a SHA-256 hash inside a snapshot, which is today's read rule and not this change", () => {
    // Pinned on purpose. The read path masks any 32+ base64-ish string (`isCredentialLikeValue`),
    // which is a UUID and a content hash as well as a legacy secret. The write path deliberately
    // keeps both, so a snapshot can hold an organization id the reader cannot see. That is a
    // separate defect from #2236 and is not cured here: narrowing the read-side value rule would
    // start showing whatever a row written before the write rule keeps in an innocuous field.
    const masked = provider({
      organizationId: "6f1a2b3c-4d5e-4f60-8a9b-0c1d2e3f4a5b",
      contentHash: "a1b2c3d4e5f6a7b8c9d0a1b2c3d4e5f6a7b8c9d0",
    })
    expect(masked).toEqual({ organizationId: "***", contentHash: "***" })
  })

  it("leaves a null snapshot null at the call site, not here", () => {
    expect(maskAuditPayload(null, auditReferenceFieldsFor("payment-provider"))).toBeNull()
  })
})

describe("isDeclaredSecretReference", () => {
  it("accepts an environment-variable name and rejects everything else", () => {
    expect(isDeclaredSecretReference("PAYMOB_TEST")).toBe(true)
    expect(isDeclaredSecretReference("paymob_test")).toBe(false)
    expect(isDeclaredSecretReference("DATABASE_URL")).toBe(false)
    expect(isDeclaredSecretReference("PLATFORM_AUTH_TICKET_SECRET")).toBe(false)
    expect(isDeclaredSecretReference("***")).toBe(false)
    expect(isDeclaredSecretReference("")).toBe(false)
    expect(isDeclaredSecretReference(123)).toBe(false)
    expect(isDeclaredSecretReference(null)).toBe(false)
  })
})
