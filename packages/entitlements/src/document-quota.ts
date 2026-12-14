import { and, eq } from "drizzle-orm"
import { documentUsageLedger, organizations, type DB, type Tx } from "@avuny/db"

import { limitFromSnapshot } from "./port.js"
import { getEntitlementSnapshot } from "./recompute.js"
import { consumeUsage, monthPeriod, readUsage } from "./usage.js"

/**
 * The shared document quota service (DOCUMENT-QUOTAS.md). Call it inside the same database
 * transaction that inserts the document, right after the insert, so a failure rolls both back and
 * a failed transaction never consumes quota. It records the document in the usage ledger and raises
 * the monthly counter of its own quota key. One document type, one key. Types never share a key.
 *
 * - First save counts, drafts included. Later edits, confirm and post do not call this at all.
 * - A retry for the same document finds its ledger row and counts nothing (idempotent).
 * - The limit is checked by one atomic counter statement, so parallel requests cannot pass it.
 * - Deleting, cancelling or voiding a document never gives quota back: there is no release here.
 * - `allowOverage` is for an offline sale already completed on a device: it is recorded and
 *   flagged `over_limit`, never refused. Online creation of that type stays blocked while the
 *   counter is at or above the limit, because the next call then fails the limit check.
 * - `historical_migration` records the ledger row without raising the counter. Only an
 *   explicitly authorized, audited import path may use it.
 */
export type DocumentQuotaSource =
  "user" | "api" | "import" | "pos_sync" | "historical_migration"

export interface ConsumeDocumentQuotaInput {
  orgId: string
  /** `limit.<type>s_per_month`, from DOCUMENT_QUOTA_TYPES. */
  quotaKey: string
  documentId: string
  /** Moment of the first save. For an offline sale, the receipt time on the device. */
  createdAt?: Date
  source?: DocumentQuotaSource
  allowOverage?: boolean
  /** Organization timezone. Read from the organization when omitted. */
  timezone?: string
}

export type ConsumeDocumentQuotaResult =
  | { ok: true; duplicate: boolean; overLimit: boolean; used: number }
  | { ok: false; limit: number; used: number }

export async function consumeDocumentQuota(
  tx: DB | Tx,
  input: ConsumeDocumentQuotaInput
): Promise<ConsumeDocumentQuotaResult> {
  const { orgId, quotaKey, documentId } = input
  const source = input.source ?? "user"

  let timezone = input.timezone
  if (!timezone) {
    const [org] = await tx
      .select({ timezone: organizations.timezone })
      .from(organizations)
      .where(eq(organizations.id, orgId))
    timezone = org?.timezone ?? "UTC"
  }
  const period = monthPeriod(input.createdAt ?? new Date(), timezone)

  // The ledger row decides "first time". A conflict means this document already counted.
  const inserted = await tx
    .insert(documentUsageLedger)
    .values({
      orgId,
      quotaKey,
      documentId,
      period,
      timezone,
      source,
      ...(input.createdAt ? { createdAt: input.createdAt } : {}),
    })
    .onConflictDoNothing({
      target: [
        documentUsageLedger.orgId,
        documentUsageLedger.quotaKey,
        documentUsageLedger.documentId,
      ],
    })
    .returning({ id: documentUsageLedger.id })
  if (!inserted[0]) {
    const [row] = await tx
      .select({
        period: documentUsageLedger.period,
        overLimit: documentUsageLedger.overLimit,
      })
      .from(documentUsageLedger)
      .where(
        and(
          eq(documentUsageLedger.orgId, orgId),
          eq(documentUsageLedger.quotaKey, quotaKey),
          eq(documentUsageLedger.documentId, documentId)
        )
      )
    return {
      ok: true,
      duplicate: true,
      overLimit: row?.overLimit ?? false,
      used: await readUsage(tx, orgId, quotaKey, row?.period ?? period),
    }
  }
  const ledgerId = inserted[0].id

  if (source === "historical_migration") {
    return {
      ok: true,
      duplicate: false,
      overLimit: false,
      used: await readUsage(tx, orgId, quotaKey, period),
    }
  }

  const limit = limitFromSnapshot(
    await getEntitlementSnapshot(tx, orgId),
    quotaKey
  )
  const used = await consumeUsage(tx, {
    orgId,
    key: quotaKey,
    amount: 1,
    limit,
    period,
  })
  if (used.ok) {
    return { ok: true, duplicate: false, overLimit: false, used: used.used }
  }

  if (input.allowOverage) {
    const over = await consumeUsage(tx, {
      orgId,
      key: quotaKey,
      amount: 1,
      limit: null,
      period,
    })
    await tx
      .update(documentUsageLedger)
      .set({ overLimit: true })
      .where(eq(documentUsageLedger.id, ledgerId))
    return {
      ok: true,
      duplicate: false,
      overLimit: true,
      used: over.ok ? over.used : used.used,
    }
  }

  // Refused: take the ledger row back so a later retry of the same document starts clean. The
  // caller rolls the transaction back as well.
  await tx
    .delete(documentUsageLedger)
    .where(eq(documentUsageLedger.id, ledgerId))
  return { ok: false, limit: used.limit, used: used.used }
}
