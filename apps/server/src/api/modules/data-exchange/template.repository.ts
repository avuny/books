import { and, desc, eq, or, sql } from "drizzle-orm"
import { mappingTemplates, mappingTemplateVersions, type DB, type MappingTemplate } from "@avuny/db"
import { isUniqueViolation } from "../shared/pg-errors.js"

export interface TemplateRepository {
  insert(v: { orgId: string; kind: "IMPORT" | "EXPORT"; entity: string; name: string; sourceSystem: string | null; definition: Record<string, unknown>; headerFingerprint: string | null; visibility: "PRIVATE" | "ORG"; ownerId: string }): Promise<{ ok: true; template: MappingTemplate } | { ok: false; reason: "name_taken" }>
  find(orgId: string, id: string): Promise<MappingTemplate | null>
  /** Non archived templates the actor may see: own private ones and every ORG one. */
  list(orgId: string, actorId: string, f: { kind?: "IMPORT" | "EXPORT"; entity?: string; fingerprint?: string }): Promise<MappingTemplate[]>
  /** Saves a change as the next version. */
  update(orgId: string, id: string, actorId: string, patch: { name?: string; visibility?: "PRIVATE" | "ORG"; definition?: Record<string, unknown>; headerFingerprint?: string | null }): Promise<{ ok: true; template: MappingTemplate } | { ok: false; reason: "name_taken" | "not_found" }>
  archive(orgId: string, id: string): Promise<MappingTemplate | null>
}

export function createTemplateRepository({ db }: { db: DB }): TemplateRepository {
  return {
    async insert(v) {
      try {
        return await db.transaction(async (tx) => {
          const [row] = await tx.insert(mappingTemplates).values({ ...v, version: 1 }).returning()
          await tx.insert(mappingTemplateVersions).values({ orgId: v.orgId, templateId: row!.id, version: 1, definition: v.definition, createdBy: v.ownerId })
          return { ok: true as const, template: row! }
        })
      } catch (e) {
        if (isUniqueViolation(e)) return { ok: false, reason: "name_taken" }
        throw e
      }
    },

    async find(orgId, id) {
      const [row] = await db.select().from(mappingTemplates).where(and(eq(mappingTemplates.orgId, orgId), eq(mappingTemplates.id, id))).limit(1)
      return row ?? null
    },

    async list(orgId, actorId, f) {
      return db
        .select()
        .from(mappingTemplates)
        .where(
          and(
            eq(mappingTemplates.orgId, orgId),
            eq(mappingTemplates.archived, false),
            or(eq(mappingTemplates.visibility, "ORG"), eq(mappingTemplates.ownerId, actorId)),
            f.kind ? eq(mappingTemplates.kind, f.kind) : undefined,
            f.entity ? eq(mappingTemplates.entity, f.entity) : undefined,
            f.fingerprint ? eq(mappingTemplates.headerFingerprint, f.fingerprint) : undefined
          )
        )
        .orderBy(desc(mappingTemplates.updatedAt))
        .limit(200)
    },

    async update(orgId, id, actorId, patch) {
      try {
        return await db.transaction(async (tx) => {
          const [cur] = await tx.select().from(mappingTemplates).where(and(eq(mappingTemplates.orgId, orgId), eq(mappingTemplates.id, id))).for("update")
          if (!cur) return { ok: false as const, reason: "not_found" as const }
          const definition = patch.definition ?? cur.definition
          const version = patch.definition ? cur.version + 1 : cur.version
          const [row] = await tx
            .update(mappingTemplates)
            .set({
              name: patch.name ?? cur.name,
              visibility: patch.visibility ?? cur.visibility,
              definition,
              headerFingerprint: patch.headerFingerprint === undefined ? cur.headerFingerprint : patch.headerFingerprint,
              version,
              updatedAt: sql`now()`,
            })
            .where(and(eq(mappingTemplates.orgId, orgId), eq(mappingTemplates.id, id)))
            .returning()
          if (patch.definition) {
            await tx.insert(mappingTemplateVersions).values({ orgId, templateId: id, version, definition, createdBy: actorId })
          }
          return { ok: true as const, template: row! }
        })
      } catch (e) {
        if (isUniqueViolation(e)) return { ok: false, reason: "name_taken" }
        throw e
      }
    },

    async archive(orgId, id) {
      const [row] = await db
        .update(mappingTemplates)
        .set({ archived: true, updatedAt: sql`now()` })
        .where(and(eq(mappingTemplates.orgId, orgId), eq(mappingTemplates.id, id)))
        .returning()
      return row ?? null
    },
  }
}
