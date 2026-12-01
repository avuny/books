import type { ReconciliationFinding, SyncEntity } from "@avuny/contracts/sync"
import { verifyAuditChain } from "./sync.audit-chain.js"
import type { SyncRepository } from "./sync.types.js"

/**
 * Reconciliation (Phase 3, migration 0068).
 *
 * A read-only drift check. It compares the sync bookkeeping
 * against itself and flags what does not line up — it never
 * auto-corrects data, never re-posts, never deletes. A run with
 * status `drift` means a human must look: the findings name the
 * capture / entry, the run is stored in sync_reconciliation_runs,
 * and GET /sync/health surfaces the latest run.
 *
 * Checks (each is a comparison the server can do without any new
 * domain port):
 * 1. PROMOTED capture with no change_log row for its posted
 *    document — the promotion flipped the capture but the remap
 *    row a later payment needs is missing (drift).
 * 2. PROMOTING capture past its lease — a crashed promote that
 *    nobody recovered yet (warning; recover via the recover
 *    endpoint, not here).
 * 3. FAILED captures older than 7 days that were never retried
 *    (info — they need a human decision, not an automatic retry).
 * 4. Hash-chained audit log verification (drift when broken).
 * 5. Presigned attachments never confirmed and past expiry —
 *    orphaned uploads in storage (warning).
 * 6. Tombstones older than the 90-day retention still present
 *    (info — retention purge is an ops job, not application code).
 *
 * Deliberately NOT checked here: derived ledger balances (no
 * domain port exposes a recomputable balance for the sync module,
 * and inventing one from change_log payloads would be a second
 * ledger, not a check) and posted-document existence (the sync
 * module must not read domain tables directly — the ports are the
 * boundary). Both belong to a domain-level reconciliation, not
 * this one; see SPEC §10.
 */
export const SYNC_RECONCILIATION_CHECK_LIMIT = 500

export interface ReconciliationCounts {
  capturesChecked: number
  promotedWithoutChangeLog: number
  stalePromoting: number
  failedOlderThan7d: number
  auditChainEntries: number
  unconfirmedAttachments: number
  tombstonesPastRetention: number
}

export interface ReconciliationResult {
  runId: string
  orgId: string
  status: "succeeded" | "drift" | "failed"
  findings: ReconciliationFinding[]
  counts: ReconciliationCounts
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000
const TOMBSTONE_RETENTION_MS = 90 * 24 * 60 * 60 * 1000

export async function runReconciliation(
  repo: SyncRepository,
  orgId: string
): Promise<ReconciliationResult> {
  const startedAt = new Date()
  const run = await repo.insertReconciliationRun({
    orgId,
    startedAt,
    finishedAt: null,
    status: "running",
    findings: [],
    counts: {},
  })
  const findings: ReconciliationFinding[] = []
  const counts: ReconciliationCounts = {
    capturesChecked: 0,
    promotedWithoutChangeLog: 0,
    stalePromoting: 0,
    failedOlderThan7d: 0,
    auditChainEntries: 0,
    unconfirmedAttachments: 0,
    tombstonesPastRetention: 0,
  }
  try {
    // 1. PROMOTED captures must have a change_log row for the posted document.
    const promoted = await repo.listPromotedCaptures(
      orgId,
      SYNC_RECONCILIATION_CHECK_LIMIT
    )
    counts.capturesChecked = promoted.length
    for (const capture of promoted) {
      if (!capture.postedDocumentId) {
        counts.promotedWithoutChangeLog += 1
        findings.push({
          code: "PROMOTED_WITHOUT_POSTED_DOCUMENT",
          severity: "drift",
          message: `Capture ${capture.id} is PROMOTED but has no posted document id`,
          captureId: capture.id,
          entity: capture.entity as ReconciliationFinding["entity"],
        })
        continue
      }
      const change = await repo.findChangeByServerEntity(
        orgId,
        capture.entity as SyncEntity,
        capture.postedDocumentId
      )
      if (!change) {
        counts.promotedWithoutChangeLog += 1
        findings.push({
          code: "PROMOTED_WITHOUT_CHANGE_LOG",
          severity: "drift",
          message: `Capture ${capture.id} is PROMOTED but no change_log row exists for its posted document ${capture.postedDocumentId} (a later payment cannot resolve the invoice)`,
          captureId: capture.id,
          entity: capture.entity as ReconciliationFinding["entity"],
        })
      }
    }

    // 2. Stale PROMOTING leases.
    const stale = await repo.listStalePromotingCaptures(
      orgId,
      SYNC_RECONCILIATION_CHECK_LIMIT
    )
    counts.stalePromoting = stale.length
    for (const capture of stale) {
      findings.push({
        code: "STALE_PROMOTION_LEASE",
        severity: "warning",
        message: `Capture ${capture.id} has been PROMOTING past its lease since ${capture.promotionLeaseExpiresAt?.toISOString() ?? "unknown"} — recover it via POST /sync/captures/${capture.id}/recover`,
        captureId: capture.id,
        entity: capture.entity as ReconciliationFinding["entity"],
      })
    }

    // 3. FAILED captures older than 7 days that were never retried
    // (info — they need a human decision, not an automatic retry).
    const failedOld = (await repo.listCapturesByStatus(orgId, "FAILED", 100)).filter(
      (c) => Date.now() - new Date(c.createdAt).getTime() > SEVEN_DAYS_MS
    )
    counts.failedOlderThan7d = failedOld.length
    for (const capture of failedOld) {
      findings.push({
        code: "FAILED_CAPTURE_UNRETRIED",
        severity: "info",
        message: `Capture ${capture.id} failed over 7 days ago (${capture.promotionErrorCode ?? "no error code"}) and was never retried`,
        captureId: capture.id,
        entity: capture.entity as ReconciliationFinding["entity"],
      })
    }

    // 4. Hash-chained audit log.
    const chain = await verifyAuditChain(repo, orgId)
    counts.auditChainEntries = chain.entries
    if (!chain.ok) {
      findings.push({
        code: "AUDIT_CHAIN_BROKEN",
        severity: "drift",
        message: `Hash-chained audit log is broken at seq ${chain.brokenAtSeq}: ${chain.reason}`,
      })
    }

    // 5. Orphaned presigned attachments (unconfirmed past expiry).
    counts.unconfirmedAttachments =
      await repo.countUnconfirmedAttachments(orgId)
    if (counts.unconfirmedAttachments > 0) {
      findings.push({
        code: "UNCONFIRMED_ATTACHMENTS",
        severity: "warning",
        message: `${counts.unconfirmedAttachments} attachment(s) were presigned but never confirmed — the uploads are unreferenced in storage`,
      })
    }

    // 6. Tombstones older than the 90-day retention still present
    // (info — retention purge is an ops job, not application code).
    const oldTombstones = (await repo.listTombstones(orgId, 100)).filter(
      (t) => Date.now() - new Date(t.deletedAt).getTime() > TOMBSTONE_RETENTION_MS
    )
    counts.tombstonesPastRetention = oldTombstones.length
    if (oldTombstones.length > 0) {
      findings.push({
        code: "TOMBSTONES_PAST_RETENTION",
        severity: "info",
        message: `${oldTombstones.length} tombstone(s) are older than the 90-day retention and can be purged by the ops job`,
      })
    }

    const hasDrift = findings.some((f) => f.severity === "drift")
    const status = hasDrift ? "drift" : "succeeded"
    const finishedAt = new Date()
    await repo.updateReconciliationRun(orgId, run.id, {
      status,
      finishedAt,
      findings: findings as unknown as Record<string, unknown>[],
      counts: counts as unknown as Record<string, number>,
    })
    return { runId: run.id, orgId, status, findings, counts }
  } catch (error) {
    await repo.updateReconciliationRun(orgId, run.id, {
      status: "failed",
      finishedAt: new Date(),
      findings: [
        {
          code: "RECONCILIATION_FAILED",
          severity: "drift",
          message: `Reconciliation failed: ${error instanceof Error ? error.message : String(error)}`,
        },
      ] as unknown as Record<string, unknown>[],
      counts: counts as unknown as Record<string, number>,
    })
    return {
      runId: run.id,
      orgId,
      status: "failed",
      findings: [
        {
          code: "RECONCILIATION_FAILED",
          severity: "drift",
          message: `Reconciliation failed: ${error instanceof Error ? error.message : String(error)}`,
        },
      ],
      counts,
    }
  }
}
