import { and, eq } from "drizzle-orm"
import { externalIdentifiers, type DB } from "@avuny/db"

/**
 * Records that `externalId` of a source system is the record `internalId`. A record has one
 * external id per source system and an external id points at one record, so the newest
 * import wins on both sides.
 */
export function createExternalIdRecorder(db: DB) {
  return async function record(a: { orgId: string; entity: string; sourceSystem: string; externalId: string; internalId: string; jobId?: string }) {
    await db
      .delete(externalIdentifiers)
      .where(and(eq(externalIdentifiers.orgId, a.orgId), eq(externalIdentifiers.entity, a.entity), eq(externalIdentifiers.sourceSystem, a.sourceSystem), eq(externalIdentifiers.internalId, a.internalId)))
    await db
      .insert(externalIdentifiers)
      .values({ orgId: a.orgId, entity: a.entity, sourceSystem: a.sourceSystem, externalId: a.externalId, internalId: a.internalId, firstJobId: a.jobId ?? null, lastJobId: a.jobId ?? null })
      .onConflictDoUpdate({
        target: [externalIdentifiers.orgId, externalIdentifiers.entity, externalIdentifiers.sourceSystem, externalIdentifiers.externalId],
        set: { internalId: a.internalId, lastJobId: a.jobId ?? null, updatedAt: new Date() },
      })
  }
}
