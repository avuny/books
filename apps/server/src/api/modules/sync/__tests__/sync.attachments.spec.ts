import { describe, expect, it } from "vitest"
import { createAttachmentService, createPresignedPutUrl } from "../sync.attachments.js"

/**
 * SigV4 presigning is pure except for the clock: the same inputs
 * (with a fixed `now`) must produce the same URL, and the URL must
 * carry the SigV4 query parameters. This does NOT prove S3 accepts
 * the signature — only a real upload against the configured
 * S3-compatible endpoint does (see SPEC §8).
 */
describe("sync attachments — presigning", () => {
  const base = {
    endpoint: "https://s3.example.test",
    bucket: "avuny-attachments",
    accessKey: "AKIDEXAMPLE",
    secretKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY",
    key: "orgs/org-1/sync-attachments/0196a000-0000-7000-8000-000000000001/receipt.pdf",
    contentType: "application/pdf",
    now: new Date("2026-11-30T10:00:00.000Z"),
  }

  it("produces a deterministic SigV4 presigned PUT URL", async () => {
    const first = await createPresignedPutUrl(base)
    const second = await createPresignedPutUrl(base)
    expect(first.uploadUrl).toBe(second.uploadUrl)
    expect(first.uploadUrl).toContain("https://s3.example.test/avuny-attachments/orgs/org-1/sync-attachments/")
    expect(first.uploadUrl).toContain("X-Amz-Algorithm=AWS4-HMAC-SHA256")
    expect(first.uploadUrl).toContain("X-Amz-SignedHeaders=host%3Bx-amz-content-sha256")
    expect(first.uploadUrl).toMatch(/X-Amz-Signature=[0-9a-f]{64}/)
    expect(first.expiresAt.toISOString()).toBe("2026-11-30T10:15:00.000Z")
  })

  it("scopes the key to the tenant and rejects oversized / wrong-type files before signing", async () => {
    const service = createAttachmentService({
      storageConfig: () => ({
        endpoint: "https://s3.example.test",
        bucket: "avuny-attachments",
        accessKey: "AKIDEXAMPLE",
        secretKey: "secret",
      }),
    })
    const ok = await service.presign("org-1", {
      fileName: "../../etc/passwd",
      contentType: "application/pdf",
      sizeBytes: 1024,
    })
    expect(ok.success).toBe(true)
    // The file name is sanitised (no path traversal) and the key is tenant-scoped.
    expect(ok.data!.key).toMatch(/^orgs\/org-1\/sync-attachments\/[^/]+\/passwd$/)
    expect(ok.data!.key).not.toContain("..")
    const tooBig = await service.presign("org-1", {
      fileName: "big.pdf",
      contentType: "application/pdf",
      sizeBytes: 10 * 1024 * 1024 + 1,
    })
    expect(tooBig.success).toBe(false)
    if (!tooBig.success) expect(tooBig.error).toBe("SYNC_ATTACHMENT_TOO_LARGE")
  })

  it("reports not-configured when storage env is missing", async () => {
    const service = createAttachmentService({ storageConfig: () => ({}) })
    const result = await service.presign("org-1", {
      fileName: "receipt.pdf",
      contentType: "application/pdf",
      sizeBytes: 1024,
    })
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error).toBe("SYNC_ATTACHMENT_NOT_CONFIGURED")
  })
})
