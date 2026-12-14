import {
  DataExchangeErrorCode as Err,
  MappingDefinitionSchema,
  dataExchangeTranslationsEn,
  type CreateMappingTemplateBody,
  type MappingTemplateDto,
  type UpdateMappingTemplateBody,
} from "@avuny/contracts"
import type { MappingTemplate } from "@avuny/db"
import { fail, ok } from "@avuny/utils"
import { exportKey, importKey } from "./data-exchange.permissions.js"
import type { DataExchangeServiceDeps } from "./data-exchange.types.js"
import { headerFingerprint } from "./template-fingerprint.js"
import type { TemplateRepository } from "./template.repository.js"

const failWith = (code: Err) => fail({ error: code, msg: dataExchangeTranslationsEn.errors[code] })

export function toMappingTemplateDto(t: MappingTemplate): MappingTemplateDto {
  return {
    id: t.id,
    kind: t.kind,
    entity: t.entity,
    name: t.name,
    sourceSystem: t.sourceSystem,
    visibility: t.visibility,
    ownerId: t.ownerId,
    version: t.version,
    archived: t.archived,
    headerFingerprint: t.headerFingerprint,
    definition: t.definition,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  }
}

type Deps = Pick<DataExchangeServiceDeps, "permissions" | "entities"> & { templateRepository?: TemplateRepository }

/**
 * Saved mappings. A template is used with the permission of its entity (import or export key).
 * PRIVATE templates exist only for their owner, ORG templates are visible to every member who
 * may use the entity, and only the owner changes or archives a template. Every definition
 * change adds an immutable version.
 */
export function createTemplateMethods(deps: Deps) {
  const repo = () => deps.templateRepository!
  const canUse = (actorId: string, kind: "IMPORT" | "EXPORT", entity: string, orgId: string) =>
    deps.permissions.check({ userId: actorId }, kind === "IMPORT" ? importKey(entity) : exportKey(entity), { resourceId: orgId, orgId })

  /** The template when the actor may see it, else null (hidden templates look missing). */
  const loadVisible = async (actorId: string, orgId: string, id: string) => {
    const t = await repo().find(orgId, id)
    if (!t || t.archived) return null
    if (t.visibility === "PRIVATE" && t.ownerId !== actorId) return null
    if (!(await canUse(actorId, t.kind, t.entity, orgId))) return null
    return t
  }

  const definitionOk = (kind: "IMPORT" | "EXPORT", entity: string, definition: Record<string, unknown>) => {
    if (kind === "EXPORT") return true
    const parsed = MappingDefinitionSchema.safeParse(definition)
    return parsed.success && parsed.data.entity === entity
  }

  return {
    async createTemplate(actorId: string, orgId: string, body: CreateMappingTemplateBody) {
      if (!deps.templateRepository) return failWith(Err.TEMPLATE_NOT_FOUND)
      if (!deps.entities.some((e) => e.key === body.entity)) return failWith(Err.TEMPLATE_INVALID)
      if (!(await canUse(actorId, body.kind, body.entity, orgId))) return failWith(Err.DATA_EXCHANGE_FORBIDDEN)
      if (!definitionOk(body.kind, body.entity, body.definition)) return failWith(Err.TEMPLATE_INVALID)
      const r = await repo().insert({
        orgId,
        kind: body.kind,
        entity: body.entity,
        name: body.name,
        sourceSystem: body.sourceSystem ?? null,
        definition: body.definition,
        headerFingerprint: body.headers?.length ? headerFingerprint(body.headers) : null,
        visibility: body.visibility,
        ownerId: actorId,
      })
      if (!r.ok) return failWith(Err.TEMPLATE_NAME_TAKEN)
      return ok({ data: toMappingTemplateDto(r.template) })
    },

    async listTemplates(actorId: string, orgId: string, q: { kind?: "IMPORT" | "EXPORT"; entity?: string }) {
      if (!deps.templateRepository) return ok({ data: { items: [] as MappingTemplateDto[] } })
      const rows = await repo().list(orgId, actorId, q)
      const allowed = new Map<string, boolean>()
      const items: MappingTemplateDto[] = []
      for (const t of rows) {
        const k = `${t.kind}:${t.entity}`
        if (!allowed.has(k)) allowed.set(k, await canUse(actorId, t.kind, t.entity, orgId))
        if (allowed.get(k)) items.push(toMappingTemplateDto(t))
      }
      return ok({ data: { items } })
    },

    /** Templates whose saved header fingerprint equals the one of the uploaded file. */
    async matchTemplates(actorId: string, orgId: string, body: { kind: "IMPORT" | "EXPORT"; entity: string; headers: string[] }) {
      if (!deps.templateRepository) return ok({ data: { items: [] as MappingTemplateDto[] } })
      if (!(await canUse(actorId, body.kind, body.entity, orgId))) return failWith(Err.DATA_EXCHANGE_FORBIDDEN)
      const rows = await repo().list(orgId, actorId, { kind: body.kind, entity: body.entity, fingerprint: headerFingerprint(body.headers) })
      return ok({ data: { items: rows.map(toMappingTemplateDto) } })
    },

    async updateTemplate(actorId: string, orgId: string, id: string, body: UpdateMappingTemplateBody) {
      if (!deps.templateRepository) return failWith(Err.TEMPLATE_NOT_FOUND)
      const t = await loadVisible(actorId, orgId, id)
      if (!t) return failWith(Err.TEMPLATE_NOT_FOUND)
      if (t.ownerId !== actorId) return failWith(Err.TEMPLATE_FORBIDDEN)
      if (body.definition && !definitionOk(t.kind, t.entity, body.definition)) return failWith(Err.TEMPLATE_INVALID)
      const r = await repo().update(orgId, id, actorId, {
        name: body.name,
        visibility: body.visibility,
        definition: body.definition,
        headerFingerprint: body.headers ? (body.headers.length ? headerFingerprint(body.headers) : null) : undefined,
      })
      if (!r.ok) return failWith(r.reason === "name_taken" ? Err.TEMPLATE_NAME_TAKEN : Err.TEMPLATE_NOT_FOUND)
      return ok({ data: toMappingTemplateDto(r.template) })
    },

    async archiveTemplate(actorId: string, orgId: string, id: string) {
      if (!deps.templateRepository) return failWith(Err.TEMPLATE_NOT_FOUND)
      const t = await loadVisible(actorId, orgId, id)
      if (!t) return failWith(Err.TEMPLATE_NOT_FOUND)
      if (t.ownerId !== actorId) return failWith(Err.TEMPLATE_FORBIDDEN)
      const row = await repo().archive(orgId, id)
      return row ? ok({ data: toMappingTemplateDto(row) }) : failWith(Err.TEMPLATE_NOT_FOUND)
    },
  }
}
