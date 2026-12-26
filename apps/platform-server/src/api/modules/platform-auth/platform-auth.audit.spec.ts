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
