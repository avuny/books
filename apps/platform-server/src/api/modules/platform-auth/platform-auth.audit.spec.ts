import { describe, expect, it } from "vitest"
import type { Database } from "@avuny/db"
import { writePlatformAudit, type PlatformAuditEntry } from "./platform-auth.audit.js"

/**
 * The audit writer masks before the insert (#2142, BKS-04). These assertions run
 * against a fake handle, so they check the one thing that can regress silently:
 * what the writer hands to `values()`. The second half of the file is as important
 * as the first: identifiers and hashes must survive, because an audit row that
 * cannot say which organization or which content hash it touched is not an audit.
 */
const capture = () => {
  const rows: Record<string, unknown>[] = []
  const handle = {
    insert: () => ({
      values: async (row: Record<string, unknown>) => {
        rows.push(row)
      },
    }),
  }
  return { rows, db: handle as unknown as Database }
}

const entry = (patch: Partial<PlatformAuditEntry> = {}): PlatformAuditEntry => ({
  adminId: null,
  action: "updated",
  resource: "payment-provider",
  resourceId: "pp_1",
  ...patch,
})

const write = async (patch: Partial<PlatformAuditEntry>) => {
  const { rows, db } = capture()
  await writePlatformAudit(db, entry(patch))
  return rows[0]!
}

describe("writePlatformAudit masks credentials", () => {
  it("masks a credential-named key in both snapshots", async () => {
    const row = await write({
      before: { secretKey: "value-one", mode: "test" },
      after: { apiKey: "value-two", mode: "live" },
    })
    expect(row.before).toEqual({ secretKey: "***", mode: "test" })
    expect(row.after).toEqual({ apiKey: "***", mode: "live" })
    expect(JSON.stringify(row)).not.toContain("value-one")
    expect(JSON.stringify(row)).not.toContain("value-two")
  })

  it("masks provider keys, AWS key ids, JWTs and PEM blocks under any key", async () => {
    const row = await write({
      after: {
        note: "sk_live_51H8xQ2abc",
        aws: "AKIAIOSFODNN7EXAMPLE",
        jwt: "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJhZG1pbiJ9.c2lnbmF0dXJlLXNpZw",
        pem: "-----BEGIN RSA PRIVATE KEY-----",
      },
    })
    expect(row.after).toEqual({ note: "***", aws: "***", jwt: "***", pem: "***" })
  })

  it("masks at depth, including inside arrays", async () => {
    const row = await write({
      after: {
        config: { gateway: { password: "hunter2", region: "eu" } },
        history: [{ token: "abc", at: "2026-12-26" }],
      },
    })
    expect(row.after).toEqual({
      config: { gateway: { password: "***", region: "eu" } },
      history: [{ token: "***", at: "2026-12-26" }],
    })
  })

  it("writes null when a caller passes no snapshot, and keeps the entry fields", async () => {
    const row = await write({ adminId: "adm_1", ipAddress: "203.0.113.9" })
    expect(row.before).toBeNull()
    expect(row.after).toBeNull()
    expect(row.adminId).toBe("adm_1")
    expect(row.resourceId).toBe("pp_1")
    expect(row.ipAddress).toBe("203.0.113.9")
  })
})

describe("writePlatformAudit keeps what makes the row an audit", () => {
  it("keeps UUIDs, content hashes and permission keys readable", async () => {
    const organizationId = "fceb7cf7-c16a-4b34-932c-822bbfc4ef5f"
    const contentHash =
      "4ca81980b8e7534b5670e73ab4f084b1bf53095eb5146a12ade6e488fa84c171"
    const row = await write({
      before: {
        organizationId,
        contentHash,
        restoredFrom: "00982cfd-bbe2-4afc-bad8-afe4b4e168c9",
        key: "limit.users",
        source: "tax-name-translations-backfill",
      },
      after: { amountMinor: 120000, currency: "EGP", status: "active" },
    })
    expect(row.before).toEqual({
      organizationId,
      contentHash,
      restoredFrom: "00982cfd-bbe2-4afc-bad8-afe4b4e168c9",
      key: "limit.users",
      source: "tax-name-translations-backfill",
    })
    expect(row.after).toEqual({ amountMinor: 120000, currency: "EGP", status: "active" })
  })
})

/**
 * Issue #2226: `secretRef` names an environment variable, so masking it made the
 * row unable to say which secret an admin wired. The first cure let the shared
 * masker decide from the key name and the value's shape, and the reviewers were
 * right to refuse it: on an append-only table a wrong inference is a permanent
 * disclosure, and the shape test is weaker than it looks. The cure is now a
 * per-call declaration by the write site that knows the field's origin, and the
 * generic masker stays fail-closed.
 */
describe("writePlatformAudit discloses only a declared reference (#2226)", () => {
  it("masks secretRef when no reference is declared", async () => {
    const row = await write({ after: { code: "paymob", secretRef: "PAYMOB_TEST" } })
    expect(row.after).toEqual({ code: "paymob", secretRef: "***" })
  })

  it("shows a declared reference and keeps every other credential-named key masked", async () => {
    const row = await write({
      after: {
        code: "paymob",
        secretRef: "PAYMOB_LIVE",
        apiKey: "PAYMOB_LIVE",
        token: "PAYMOB_LIVE",
        config: { password: "PAYMOB_LIVE" },
      },
      referenceFields: ["secretRef"],
    })
    expect(row.after).toEqual({
      code: "paymob",
      secretRef: "PAYMOB_LIVE",
      apiKey: "***",
      token: "***",
      config: { password: "***" },
    })
  })

  it("masks a declared value that is not an environment-variable name", async () => {
    const pasted = ["sk", "live", "51H8xQ2abc"].join("_")
    const row = await write({
      after: { secretRef: pasted, lower: "paymob_live" },
      referenceFields: ["secretRef", "lower"],
    })
    expect(row.after).toEqual({ secretRef: "***", lower: "***" })
    expect(JSON.stringify(row)).not.toContain(pasted)
  })

  it("masks a declared value that is credential-shaped even when it fits the name pattern", async () => {
    const awsKeyId = "AKIAIOSFODNN7EXAMPLE"
    const row = await write({
      after: { secretRef: awsKeyId },
      referenceFields: ["secretRef"],
    })
    expect(row.after).toEqual({ secretRef: "***" })
    expect(JSON.stringify(row)).not.toContain(awsKeyId)
  })

  it("masks a reserved platform name that the contract would reject", async () => {
    const row = await write({
      after: { secretRef: "PLATFORM_TOTP_ENC_KEY" },
      referenceFields: ["secretRef"],
    })
    expect(row.after).toEqual({ secretRef: "***" })
  })

  it("does not reach into nested keys or arrays on a top-level declaration", async () => {
    const row = await write({
      after: {
        secretRef: "PAYMOB_TEST",
        history: [{ secretRef: "PAYMOB_OTHER" }],
        nested: { secretRef: "PAYMOB_NESTED" },
      },
      referenceFields: ["secretRef"],
    })
    expect(row.after).toEqual({
      secretRef: "PAYMOB_TEST",
      history: [{ secretRef: "***" }],
      nested: { secretRef: "***" },
    })
  })

  it("discloses a nested reference only when its full path is declared", async () => {
    const row = await write({
      after: { history: [{ secretRef: "PAYMOB_OTHER" }] },
      referenceFields: ["history.0.secretRef"],
    })
    expect(row.after).toEqual({ history: [{ secretRef: "PAYMOB_OTHER" }] })
  })

  it("masks a declared reference that is not a string", async () => {
    const row = await write({
      after: { secretRef: { name: "PAYMOB_TEST" }, other: ["PAYMOB_TEST"] },
      referenceFields: ["secretRef", "other"],
    })
    expect(row.after).toEqual({ secretRef: "***", other: "***" })
  })
})
