import {
  ATTACHMENT_RECOVERY_DAYS,
  ATTACHMENT_STORAGE_KEY,
} from "@avuny/contracts/attachment"
import { attachments, organizations, type DB } from "@avuny/db"
import { releaseUsage } from "@avuny/entitlements"
import { and, asc, eq, inArray, isNotNull, lte } from "drizzle-orm"

import type { AttachmentStore } from "./attachment-store.js"

/**
 * Attachment retention (attachments SPEC section 7, owner decision A8 of Dec 2, 2026). Two rules,
 * both with a 30 day window:
 *  1. A soft deleted file is removed for good 30 days after it was deleted (a restore inside the
 *     window cancels it, because a restored row is no longer `deleted`).
 *  2. When an organization is closed, its files stay for 30 days (downloadable, and kept if the
 *     organization is reopened). After that every file of that organization is removed.
 * The usage counter gets the bytes back. Rows go first and the store second, so a file is never
 * left readable without its row. Every pass is bounded, so one run stays small; the next daily run
 * continues where this one stopped.
 */
export const RETENTION_MAX_FILES_PER_RUN = 500
export const RETENTION_MAX_ORGS_PER_RUN = 20

const DAY_MS = 86_400_000

export interface RetentionResult {
  /** Soft deleted files removed for good. */
  deletedFiles: number
  /** Files removed because their organization had been closed for the retention period. */
  closedOrgFiles: number
  /** Organizations whose files were removed in this run. */
  closedOrgs: number
  bytesReleased: number
}

type Gone = { id: string; sizeBytes: number }

async function removeRows(
  db: DB,
  store: AttachmentStore,
  orgId: string,
  gone: Gone[]
): Promise<number> {
  if (gone.length === 0) return 0
  await store.deleteMany(
    orgId,
    gone.map((g) => g.id)
  )
  const bytes = gone.reduce((sum, g) => sum + g.sizeBytes, 0)
  await releaseUsage(db, { orgId, key: ATTACHMENT_STORAGE_KEY, amount: bytes })
  return bytes
}

export async function runAttachmentRetention(
  deps: { db: DB; store: AttachmentStore },
  now: Date,
  days: number = ATTACHMENT_RECOVERY_DAYS
): Promise<RetentionResult> {
  const { db, store } = deps
  const cutoff = new Date(now.getTime() - days * DAY_MS)
  const result: RetentionResult = {
    deletedFiles: 0,
    closedOrgFiles: 0,
    closedOrgs: 0,
    bytesReleased: 0,
  }
  let budget = RETENTION_MAX_FILES_PER_RUN

  // 1. Soft deleted files past the recovery window.
  const due = await db
    .select({ id: attachments.id, orgId: attachments.orgId })
    .from(attachments)
    .where(
      and(
        eq(attachments.status, "deleted"),
        isNotNull(attachments.deletedAt),
        lte(attachments.deletedAt, cutoff)
      )
    )
    .orderBy(asc(attachments.deletedAt))
    .limit(budget)
  const byOrg = new Map<string, string[]>()
  for (const d of due) byOrg.set(d.orgId, [...(byOrg.get(d.orgId) ?? []), d.id])
  for (const [orgId, ids] of byOrg) {
    // The status check is repeated here so a file restored a moment ago is left alone.
    const gone = await db
      .delete(attachments)
      .where(
        and(
          eq(attachments.orgId, orgId),
          inArray(attachments.id, ids),
          eq(attachments.status, "deleted"),
          lte(attachments.deletedAt, cutoff)
        )
      )
      .returning({ id: attachments.id, sizeBytes: attachments.sizeBytes })
    result.bytesReleased += await removeRows(db, store, orgId, gone)
    result.deletedFiles += gone.length
  }
  budget -= due.length

  // 2. Files of organizations closed for longer than the retention period.
  if (budget <= 0) return result
  const closed = await db
    .selectDistinct({ orgId: attachments.orgId })
    .from(attachments)
    .innerJoin(organizations, eq(organizations.id, attachments.orgId))
    .where(
      and(
        eq(organizations.status, "closed"),
        isNotNull(organizations.deletedAt),
        lte(organizations.deletedAt, cutoff)
      )
    )
    .limit(RETENTION_MAX_ORGS_PER_RUN)
  for (const { orgId } of closed) {
    if (budget <= 0) break
    const rows = await db
      .select({ id: attachments.id })
      .from(attachments)
      .where(eq(attachments.orgId, orgId))
      .limit(budget)
    if (rows.length === 0) continue
    // Re-check that the organization is still closed right before deleting (it may have been reopened).
    const [still] = await db
      .select({ id: organizations.id })
      .from(organizations)
      .where(
        and(
          eq(organizations.id, orgId),
          eq(organizations.status, "closed"),
          isNotNull(organizations.deletedAt),
          lte(organizations.deletedAt, cutoff)
        )
      )
    if (!still) continue
    const gone = await db
      .delete(attachments)
      .where(
        and(
          eq(attachments.orgId, orgId),
          inArray(
            attachments.id,
            rows.map((r) => r.id)
          )
        )
      )
      .returning({ id: attachments.id, sizeBytes: attachments.sizeBytes })
    result.bytesReleased += await removeRows(db, store, orgId, gone)
    result.closedOrgFiles += gone.length
    result.closedOrgs += 1
    budget -= gone.length
  }
  return result
}
