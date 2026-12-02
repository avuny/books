import { describe, expect, it } from "vitest"
import { runReconciliation } from "../sync.reconciliation.js"
import {
  createFakeSyncRepository,
  makeChangeLogRow,
} from "../testing.js"

const ORG = "org-1"

describe("sync reconciliation (Phase 3)", () => {
  it("flags a PROMOTED capture with no change_log row as drift", async () => {
    const repo = createFakeSyncRepository()
    await repo.insertCapture({
      orgId: ORG,
      entity: "sales_invoice",
      entityId: "0196a000-0000-7000-8000-000000000012",
      status: "PROMOTED",
      postedDocumentId: "invoice-1",
      promotionErrorCode: null,
      payload: {},
      expiresAt: null,
    })
    const result = await runReconciliation(repo, ORG)
    expect(result.status).toBe("drift")
    expect(
      result.findings.some((f) => f.code === "PROMOTED_WITHOUT_CHANGE_LOG")
    ).toBe(true)
    const stored = await repo.latestReconciliationRun(ORG)
    expect(stored).not.toBeNull()
    expect(stored!.status).toBe("drift")
  })

  it("succeeds when every PROMOTED capture has its change_log row", async () => {
    const repo = createFakeSyncRepository([
      makeChangeLogRow({
        changeId: 1,
        orgId: ORG,
        entity: "sales_invoice",
        entityId: "invoice-1",
        clientEntityId: "0196a000-0000-7000-8000-000000000012",
        serverEntityId: "invoice-1",
        version: 1,
      }),
    ])
    await repo.insertCapture({
      orgId: ORG,
      entity: "sales_invoice",
      entityId: "0196a000-0000-7000-8000-000000000012",
      status: "PROMOTED",
      postedDocumentId: "invoice-1",
      promotionErrorCode: null,
      payload: {},
      expiresAt: null,
    })
    const result = await runReconciliation(repo, ORG)
    expect(result.status).toBe("succeeded")
    expect(result.findings).toHaveLength(0)
    expect(result.counts.capturesChecked).toBe(1)
  })

  it("flags a stale PROMOTING lease as a warning (not drift)", async () => {
    const repo = createFakeSyncRepository()
    const capture = await repo.insertCapture({
      orgId: ORG,
      entity: "stock_movement",
      entityId: "0196a000-0000-7000-8000-000000000042",
      status: "CAPTURED",
      payload: { type: "sale", lines: [] },
      expiresAt: null,
    })
    await repo.claimPromotion(ORG, capture.id, 900)
    const row = repo.captures.get(
      `${ORG}:stock_movement:0196a000-0000-7000-8000-000000000042`
    )!
    row.promotionLeaseExpiresAt = new Date(Date.now() - 1000)
    const result = await runReconciliation(repo, ORG)
    expect(result.status).toBe("succeeded")
    expect(
      result.findings.some((f) => f.code === "STALE_PROMOTION_LEASE")
    ).toBe(true)
    expect(result.counts.stalePromoting).toBe(1)
  })

  it("flags unconfirmed attachments as a warning", async () => {
    const repo = createFakeSyncRepository()
    await repo.insertAttachment({
      orgId: ORG,
      key: "orgs/org-1/sync-attachments/x/receipt.pdf",
      fileName: "receipt.pdf",
      contentType: "application/pdf",
      sizeBytes: 1024,
      status: "PRESIGNED",
      parentEntity: null,
      parentEntityId: null,
      confirmedAt: null,
      expiresAt: new Date(Date.now() + 900_000),
    })
    const result = await runReconciliation(repo, ORG)
    expect(
      result.findings.some((f) => f.code === "UNCONFIRMED_ATTACHMENTS")
    ).toBe(true)
    expect(result.counts.unconfirmedAttachments).toBe(1)
  })
})
